package app.training.adaptation.settings;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** What may be saved (stage 2-5, ADR 0024). */
class SettingsValidatorTest {
    final ObjectMapper json = new ObjectMapper();

    private SettingsValidator.Result apply(String changesJson) {
        try {
            Map<String, JsonNode> changes = new LinkedHashMap<>();
            json.readTree(changesJson).properties().forEach(e -> changes.put(e.getKey(), e.getValue()));
            return SettingsValidator.apply(SettingsCatalog.defaults(json), changes);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private String code(String changesJson) {
        var r = apply(changesJson);
        assertThat(r.problems()).as(changesJson).hasSize(1);
        return r.problems().get(0).code();
    }

    @Test
    void everyCatalogSettingHasRulesAndItsDefaultIsAllowed() {
        assertThat(SettingsRules.all().keySet()).containsExactlyInAnyOrderElementsOf(
                SettingsCatalog.all().stream().map(SettingsCatalog.Setting::path).toList());
        var defaults = new LinkedHashMap<String, JsonNode>();
        for (var s : SettingsCatalog.all()) defaults.put(s.path(), json.valueToTree(s.defaultValue()));
        var emptied = json.createObjectNode();
        var r = SettingsValidator.apply(emptied, defaults);
        assertThat(r.problems()).isEmpty();
    }

    /** The Settings screen words every value itself (i18n keys), so a new catalog value needs both texts there. */
    @Test
    void everyCatalogSettingHasALabelAndAnExplanationOnScreen() throws Exception {
        var items = json.readTree(new java.io.File("../frontend/src/i18n/en.json")).path("settings").path("items");
        for (var s : SettingsCatalog.all()) {
            var node = SettingsCatalog.at(items, s.path());
            assertThat(node).as("settings.items." + s.path() + " in en.json").isNotNull();
            assertThat(node.path("label").asText()).as(s.path()).isNotBlank();
            assertThat(node.path("why").asText()).as(s.path()).isNotBlank();
        }
    }

    @Test
    void theStoreHoldsNoModuleOneOrHoldoutValue() {
        assertThat(SettingsRules.all().keySet()).allMatch(p -> p.startsWith("signals.") || p.startsWith("engine.")
                || p.startsWith("planning."));
    }

    @Test
    void aChangedValueIsAppliedAndNamed() {
        var r = apply("{\"engine.volume.acwrThreshold\": 0.8}");
        assertThat(r.problems()).isEmpty();
        assertThat(r.changed()).containsExactly("engine.volume.acwrThreshold");
        assertThat(SettingsCatalog.at(r.document(), "engine.volume.acwrThreshold").asDouble()).isEqualTo(0.8);
    }

    @Test
    void theSameNumberWrittenDifferentlyIsNoChange() {
        var r = apply("{\"engine.volume.acwrThreshold\": 1.30, \"engine.horizonDays\": 7.0, \"signals.load.dailyLoad\": \"edwards\"}");
        assertThat(r.problems()).isEmpty();
        assertThat(r.changed()).isEmpty();
    }

    @Test
    void unknownPathsAreRefused() {
        for (var p : new String[] {"app.metrics.banister-male-k1", "metrics.featureVersion", "holdout.minRecoveryDays", "engine"})
            assertThat(code("{\"" + p + "\": 1}")).isEqualTo("UNKNOWN");
    }

    @Test
    void typesRangesAndChoicesAreChecked() {
        assertThat(code("{\"engine.horizonDays\": \"7\"}")).isEqualTo("TYPE");
        assertThat(code("{\"engine.horizonDays\": null}")).isEqualTo("TYPE");
        assertThat(code("{\"engine.horizonDays\": 7.5}")).isEqualTo("NOT_WHOLE");
        assertThat(code("{\"engine.horizonDays\": 2}")).isEqualTo("RANGE");
        assertThat(code("{\"engine.reduce.share\": 0.51}")).isEqualTo("RANGE");
        assertThat(code("{\"signals.sleep.surplusPaysBack\": 1}")).isEqualTo("TYPE");
        assertThat(code("{\"signals.load.dailyLoad\": \"tss\"}")).isEqualTo("CHOICE");
        assertThat(code("{\"planning.defaultDemand.hills\": \"HARD\"}")).isEqualTo("CHOICE");
        var r = apply("{\"engine.horizonDays\": 99}");
        assertThat(r.problems().get(0).params()).containsEntry("min", 3L).containsEntry("max", 10L);
    }

    @Test
    void acuteMustBeShorterThanChronic() {
        assertThat(code("{\"signals.load.acuteSpanDays\": 14, \"signals.load.chronicSpanDays\": 14}")).isEqualTo("LESS");
    }

    @Test
    void theOtherRelations() {
        assertThat(code("{\"signals.readiness.trendShortDays\": 7}")).isEqualTo("LESS");
        assertThat(code("{\"engine.horizonDays\": 3, \"engine.red.swapWindowDays\": 3}")).isEqualTo("LESS");
        assertThat(code("{\"signals.foster.windowDays\": 5, \"signals.foster.minKnownDays\": 6}")).isEqualTo("AT_MOST");
        assertThat(code("{\"engine.sleep.minKnownNights\": 8}")).isEqualTo("AT_MOST");
    }

    @Test
    void reviewDaysPlusRaceWeekMustFitWhatTheEngineReads() {
        assertThat(code("{\"engine.horizonDays\": 10, \"engine.raceWeekDays\": 7}")).isEqualTo("HORIZON_PLUS_RACE_WEEK");
        assertThat(apply("{\"engine.horizonDays\": 9, \"engine.raceWeekDays\": 7}").problems()).isEmpty();
    }
}
