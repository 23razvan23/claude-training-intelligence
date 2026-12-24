package app.training.adaptation.settings;

import app.training.adaptation.settings.SettingsRules.Kind;
import app.training.adaptation.settings.SettingsRules.Spec;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.BooleanNode;
import com.fasterxml.jackson.databind.node.DecimalNode;
import com.fasterxml.jackson.databind.node.IntNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Checks a set of changes against {@link SettingsRules} and applies them to a copy of the current document (stage 2-5,
 * ADR 0024). Pure. Only paths of the catalog can be written, so nothing outside the engine's settings (Module 1's
 * scoring constants, the holdout pass marks) can be changed through it.
 */
public final class SettingsValidator {
    private SettingsValidator() {}

    /** One thing wrong with a change; {@code code} is what the screen translates, {@code params} fill its text. */
    public record Problem(String path, String code, Map<String, Object> params) {}

    /**
     * @param document the current document with the accepted changes applied
     * @param changed  the paths whose value really differs from the current one
     * @param problems empty when everything may be saved
     */
    public record Result(ObjectNode document, List<String> changed, List<Problem> problems) {}

    public static Result apply(ObjectNode current, Map<String, JsonNode> changes) {
        var doc = current.deepCopy();
        var changed = new ArrayList<String>();
        var problems = new ArrayList<Problem>();
        changes.forEach((path, raw) -> {
            Spec spec = SettingsRules.of(path);
            if (spec == null) {
                problems.add(problem(path, "UNKNOWN"));
                return;
            }
            JsonNode value = normalise(path, raw, spec, problems);
            if (value == null) return;
            JsonNode old = SettingsCatalog.at(current, path);
            if (same(old, value)) return;
            set(doc, path, value);
            changed.add(path);
        });
        relations(doc, changed, problems);
        return new Result(doc, changed, problems);
    }

    /** Numbers are compared as numbers (0.10 equals 0.1), everything else exactly. */
    public static boolean same(JsonNode a, JsonNode b) {
        if (a == null || b == null) return a == b;
        if (a.isNumber() && b.isNumber()) return a.decimalValue().compareTo(b.decimalValue()) == 0;
        return a.equals(b);
    }

    private static JsonNode normalise(String path, JsonNode v, Spec spec, List<Problem> problems) {
        if (v == null || v.isNull()) {
            problems.add(problem(path, "TYPE"));
            return null;
        }
        switch (spec.kind()) {
            case BOOLEAN -> {
                if (v.isBoolean()) return BooleanNode.valueOf(v.asBoolean());
                problems.add(problem(path, "TYPE"));
                return null;
            }
            case CHOICE -> {
                if (v.isTextual() && spec.choices().contains(v.asText())) return TextNode.valueOf(v.asText());
                problems.add(problem(path, v.isTextual() ? "CHOICE" : "TYPE"));
                return null;
            }
            default -> {
                if (!v.isNumber()) {
                    problems.add(problem(path, "TYPE"));
                    return null;
                }
                BigDecimal n = v.decimalValue();
                if (spec.kind() == Kind.INTEGER && n.stripTrailingZeros().scale() > 0) {
                    problems.add(problem(path, "NOT_WHOLE"));
                    return null;
                }
                if (n.compareTo(BigDecimal.valueOf(spec.min())) < 0 || n.compareTo(BigDecimal.valueOf(spec.max())) > 0) {
                    problems.add(problem(path, "RANGE", "min", plain(spec.min()), "max", plain(spec.max())));
                    return null;
                }
                return spec.kind() == Kind.INTEGER ? IntNode.valueOf(n.intValueExact()) : DecimalNode.valueOf(n);
            }
        }
    }

    /** Relations are checked on the resulting document, but only those a change touches. */
    private static void relations(ObjectNode doc, List<String> changed, List<Problem> problems) {
        for (var r : SettingsRules.LESS)
            if (touches(changed, r.left(), r.right()) && number(doc, r.left()).compareTo(number(doc, r.right())) >= 0)
                problems.add(problem(side(changed, r.left(), r.right()), "LESS", "smaller", r.left(), "larger", r.right()));
        for (var r : SettingsRules.AT_MOST)
            if (touches(changed, r.left(), r.right()) && number(doc, r.left()).compareTo(number(doc, r.right())) > 0)
                problems.add(problem(side(changed, r.left(), r.right()), "AT_MOST", "smaller", r.left(), "larger", r.right()));

        String horizon = "engine.horizonDays", race = "engine.raceWeekDays";
        if (touches(changed, horizon, race)
                && number(doc, horizon).intValue() + number(doc, race).intValue() > SettingsRules.MAX_HORIZON_PLUS_RACE_WEEK)
            problems.add(problem(side(changed, horizon, race), "HORIZON_PLUS_RACE_WEEK",
                    "max", SettingsRules.MAX_HORIZON_PLUS_RACE_WEEK));
    }

    private static boolean touches(List<String> changed, String a, String b) {
        return changed.contains(a) || changed.contains(b);
    }

    /** The field to show the problem on: the one the coach changed. */
    private static String side(List<String> changed, String a, String b) {
        return changed.contains(a) ? a : b;
    }

    private static BigDecimal number(ObjectNode doc, String path) {
        return SettingsCatalog.at(doc, path).decimalValue();
    }

    private static Object plain(double d) {
        return d == Math.rint(d) ? (Object) (long) d : (Object) d;
    }

    private static void set(ObjectNode doc, String path, JsonNode value) {
        String[] parts = path.split("\\.");
        ObjectNode n = doc;
        for (int i = 0; i < parts.length - 1; i++) n = n.get(parts[i]) instanceof ObjectNode o ? o : n.putObject(parts[i]);
        n.set(parts[parts.length - 1], value);
    }

    private static Problem problem(String path, String code, Object... kv) {
        var params = new LinkedHashMap<String, Object>();
        for (int i = 0; i + 1 < kv.length; i += 2) params.put((String) kv[i], kv[i + 1]);
        return new Problem(path, code, params);
    }
}
