package app.training.adaptation.settings;

import app.training.common.ApiException;
import app.training.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * The settings store for the Settings screen (ADR 0021, stage 2-5 ADR 0024). Coach only, reads and writes. The only
 * thing that can be written is a value of the engine's settings catalog.
 */
@RestController
@RequestMapping("/api/settings")
@PreAuthorize("hasRole('COACH')")
public class SettingsController {
    public static final String CODE_INVALID = "SETTINGS_INVALID";
    /** Longest note a version may carry; a display limit. */
    static final int MAX_NOTE = 500;

    private final SettingsService settings;
    private final SettingsSaveService saves;
    private final SettingsApplyService apply;
    private final FixedValuesService fixed;

    public SettingsController(SettingsService settings, SettingsSaveService saves, SettingsApplyService apply, FixedValuesService fixed) {
        this.settings = settings;
        this.saves = saves;
        this.apply = apply;
        this.fixed = fixed;
    }

    public record Entry(String path, JsonNode value, Object defaultValue, String rationale, String group, String kind, String unit,
                        Double min, Double max, List<String> choices) {}

    public record Current(long version, String note, Instant createdAt, List<Entry> values) {}

    public record Change(String path, JsonNode from, JsonNode to) {}

    public record Version(long version, String note, Instant createdAt, String createdBy, List<Change> changes) {}

    /** {@code changes}: dotted path → new value. {@code baseVersion}: the version the coach was looking at. */
    public record SaveRequest(Long baseVersion, Map<String, JsonNode> changes, String note) {}

    /** {@code saved} false: nothing differed, no version was added and nothing was recomputed. */
    public record SaveResult(boolean saved, long version, List<SettingsApplyService.AthleteResult> athletes) {}

    /** The current version: every catalog value with its default, rationale, unit and allowed values. */
    @GetMapping
    public Current current() {
        var s = settings.current();
        var values = SettingsCatalog.all().stream().map(c -> {
            var spec = SettingsRules.of(c.path());
            return new Entry(c.path(), s.node(c.path()), c.defaultValue(), c.rationale(), spec.group(), spec.kind().name(),
                    spec.unit(), spec.min(), spec.max(), spec.choices());
        }).toList();
        return new Current(s.id(), s.note(), s.createdAt(), values);
    }

    /** Newest first, each with what it changed compared with the version before it. */
    @GetMapping("/versions")
    public List<Version> versions() {
        var rows = settings.history();
        var authors = settings.authors();
        var out = new ArrayList<Version>(rows.size());
        for (int i = 0; i < rows.size(); i++) {
            var v = rows.get(i);
            var changes = new ArrayList<Change>();
            if (i + 1 < rows.size()) {
                var before = rows.get(i + 1);
                for (var c : SettingsCatalog.all()) {
                    var from = SettingsCatalog.at(before.settings(), c.path());
                    var to = SettingsCatalog.at(v.settings(), c.path());
                    if (!SettingsValidator.same(from, to)) changes.add(new Change(c.path(), from, to));
                }
            }
            out.add(new Version(v.id(), v.note(), v.createdAt(), authors.get(v.id()), changes));
        }
        return out;
    }

    /** Saves a new version, then recomputes signals and suggestions of every athlete (a failure there keeps the version). */
    @PostMapping
    public Object save(@RequestBody SaveRequest request, @AuthenticationPrincipal CurrentUser user) {
        if (request.baseVersion() == null || request.changes() == null)
            throw ApiException.badRequest("baseVersion and changes are required");
        String note = request.note() == null || request.note().isBlank() ? null : request.note().strip();
        if (note != null && note.length() > MAX_NOTE) throw ApiException.badRequest("A note can be at most " + MAX_NOTE + " characters");
        var saved = saves.save(request.baseVersion(), request.changes(), note, user == null ? null : user.id());
        if (!saved.problems().isEmpty()) {
            var problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Some values are not allowed; nothing was saved.");
            problem.setProperty("code", CODE_INVALID);
            problem.setProperty("problems", saved.problems());
            return problem;
        }
        if (saved.changed().isEmpty()) return new SaveResult(false, saved.version(), List.of());
        return new SaveResult(true, saved.version(), apply.applyToAll());
    }

    /** Recompute and re-run with the current settings, without saving: for when that failed after a save. */
    @PostMapping("/apply")
    public SaveResult applyCurrent() {
        return new SaveResult(false, settings.current().id(), apply.applyToAll());
    }

    /** The values that can't be changed here, for one athlete's ACTIVE model (the frozen ones) and the app as a whole. */
    @GetMapping("/fixed")
    public List<FixedValuesService.Group> fixedValues(@RequestParam(required = false) Long athleteId) {
        return fixed.read(athleteId);
    }
}
