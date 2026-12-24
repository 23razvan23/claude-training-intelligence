package app.training.adaptation.settings;

import app.training.planning.SessionTypes;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * What a value of each {@link SettingsCatalog} setting may be (stage 2-5, ADR 0024): its kind, unit, screen group,
 * allowed range or choices, and the relations between values. The ranges are guard rails against typing mistakes and
 * against values the code cannot work with. They are heuristics [configurable], not sports science: a value inside a
 * range is not thereby a good choice.
 */
public final class SettingsRules {
    private SettingsRules() {}

    public enum Kind { INTEGER, DECIMAL, BOOLEAN, CHOICE }

    /** {@code unit}: days, weeks, nights, share (0.25 = 25%), ratio, factor or none. */
    public record Spec(Kind kind, String unit, String group, Double min, Double max, List<String> choices) {}

    /** {@code left < right} (strict) or {@code left <= right}, each optionally multiplied or added to (see the validator). */
    public record Relation(String code, String left, String right) {}

    /**
     * How far ahead the engine reads the plan is 14 days (SuggestionService.AHEAD_DAYS); race week can start up to
     * horizonDays - 1 days after today and reaches raceWeekDays - 1 further, so the two together are at most 16.
     */
    public static final int MAX_HORIZON_PLUS_RACE_WEEK = 16;

    private static final Map<String, Spec> SPECS;

    static {
        var m = new LinkedHashMap<String, Spec>();
        m.put("signals.load.dailyLoad", new Spec(Kind.CHOICE, "none", "load", null, null, List.of("edwards", "banister")));
        whole(m, "signals.load.acuteSpanDays", "days", "load", 3, 14);
        whole(m, "signals.load.chronicSpanDays", "days", "load", 14, 84);
        whole(m, "signals.foster.windowDays", "days", "load", 5, 14);
        whole(m, "signals.foster.minKnownDays", "days", "load", 3, 7);
        whole(m, "signals.running.shortWindowDays", "days", "load", 3, 14);
        whole(m, "signals.running.longWindowDays", "days", "load", 14, 42);
        whole(m, "signals.readiness.trendShortDays", "days", "readiness", 2, 7);
        whole(m, "signals.readiness.trendLongDays", "days", "readiness", 5, 21);
        whole(m, "signals.sleep.debtWindowDays", "nights", "readiness", 3, 14);
        m.put("signals.sleep.surplusPaysBack", new Spec(Kind.BOOLEAN, "none", "readiness", null, null, null));
        whole(m, "signals.subjective.niggleStaleDays", "days", "readiness", 3, 30);
        whole(m, "signals.tolerance.lookbackDays", "days", "tolerance", 84, 730);
        whole(m, "signals.tolerance.windowWeeks", "weeks", "tolerance", 2, 8);
        number(m, "signals.tolerance.interruptedWeekShare", "share", "tolerance", 0.2, 0.9);
        number(m, "signals.tolerance.decayPerWeek", "share", "tolerance", 0, 0.3);
        whole(m, "signals.tolerance.graceWeeks", "weeks", "tolerance", 0, 4);
        whole(m, "signals.tolerance.returnWeeks", "weeks", "tolerance", 1, 4);
        number(m, "signals.tolerance.chronicCapFactor", "factor", "tolerance", 0.8, 1.5);
        whole(m, "engine.horizonDays", "days", "review", 3, 10);
        whole(m, "engine.raceWeekDays", "days", "review", 3, 10);
        whole(m, "engine.red.swapWindowDays", "days", "recovery", 1, 6);
        number(m, "engine.replace.easyShare", "share", "recovery", 0.3, 0.9);
        whole(m, "engine.yellow.streakDays", "days", "recovery", 1, 5);
        number(m, "engine.reduce.share", "share", "recovery", 0.1, 0.5);
        number(m, "engine.volume.toleranceMargin", "share", "volume", 0, 0.3);
        number(m, "engine.volume.acwrThreshold", "ratio", "volume", 0.5, 2.5);
        number(m, "engine.volume.maxEasyCutShare", "share", "volume", 0, 0.5);
        number(m, "engine.volume.maxLongCutShare", "share", "volume", 0, 0.5);
        number(m, "engine.volume.acwrOnlyEasyCutShare", "share", "volume", 0, 0.5);
        number(m, "engine.sleep.debtNights", "nights", "other", 0.25, 3);
        whole(m, "engine.sleep.minKnownNights", "nights", "other", 1, 14);
        whole(m, "engine.niggle.healthMessageDays", "days", "other", 1, 14);
        whole(m, "engine.illness.activeDays", "days", "other", 1, 4);
        whole(m, "engine.illness.returnDays", "days", "other", 1, 4);
        whole(m, "engine.restore.weeks", "weeks", "other", 1, 3); // the engine reads 28 days back
        number(m, "engine.restore.underShare", "share", "other", 0.5, 0.95);
        number(m, "engine.restore.stepShare", "share", "other", 0, 0.15);
        var demands = new ArrayList<String>();
        for (var d : SessionTypes.Demand.values()) demands.add(d.name());
        for (var t : SessionTypes.all())
            m.put("planning.defaultDemand." + t.code(),
                    new Spec(Kind.CHOICE, "none", "demand", null, null, Collections.unmodifiableList(demands)));
        SPECS = Collections.unmodifiableMap(m);
    }

    /** {@code left} must be smaller than {@code right}. */
    static final List<Relation> LESS = List.of(
            new Relation("LESS", "signals.load.acuteSpanDays", "signals.load.chronicSpanDays"),
            new Relation("LESS", "signals.running.shortWindowDays", "signals.running.longWindowDays"),
            new Relation("LESS", "signals.readiness.trendShortDays", "signals.readiness.trendLongDays"),
            new Relation("LESS", "engine.red.swapWindowDays", "engine.horizonDays"));

    /** {@code left} must not be larger than {@code right}. */
    static final List<Relation> AT_MOST = List.of(
            new Relation("AT_MOST", "signals.foster.minKnownDays", "signals.foster.windowDays"),
            new Relation("AT_MOST", "engine.sleep.minKnownNights", "signals.sleep.debtWindowDays"));

    public static Spec of(String path) {
        return SPECS.get(path);
    }

    public static Map<String, Spec> all() {
        return SPECS;
    }

    private static void whole(Map<String, Spec> m, String path, String unit, String group, int min, int max) {
        m.put(path, new Spec(Kind.INTEGER, unit, group, (double) min, (double) max, null));
    }

    private static void number(Map<String, Spec> m, String path, String unit, String group, double min, double max) {
        m.put(path, new Spec(Kind.DECIMAL, unit, group, min, max, null));
    }
}
