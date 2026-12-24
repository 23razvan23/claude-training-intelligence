package app.training.adaptation.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.training.IntegrationTest;
import app.training.adaptation.engine.SuggestionRepository;
import app.training.adaptation.engine.SuggestionService;
import app.training.adaptation.signals.SignalService;
import app.training.planning.PlanModels.PlanRequest;
import app.training.planning.PlanModels.SessionRequest;
import app.training.planning.PlanService;
import app.training.security.CurrentUser;
import app.training.security.Role;
import app.training.security.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Saving settings against a real database (stage 2-5, ADR 0024): new versions only, coach only, outdated and invalid
 * saves refused, frozen values out of reach, and a changed rule threshold showing in the next suggestions. Synthetic
 * data only. The database is shared, so every test leaves the defaults behind.
 */
@AutoConfigureMockMvc
class SettingsSaveIT extends IntegrationTest {
    @Autowired SettingsService settings;
    @Autowired SettingsRepository repo;
    @Autowired SignalService signals;
    @Autowired SuggestionService suggestions;
    @Autowired SuggestionRepository suggestionRepo;
    @Autowired PlanService plans;
    @Autowired UserRepository users;
    @Autowired ObjectMapper json;
    @Autowired MockMvc mvc;

    @AfterEach
    void backToTheDefaults() {
        var defaults = SettingsCatalog.defaults(json);
        if (!defaults.equals(settings.current().settings())) repo.insert(defaults, "test: back to the defaults", null);
    }

    private CurrentUser login(Role role, Long athlete) {
        return users.findById(users.insert(role.name().toLowerCase() + "-save-" + System.nanoTime(), "x", role, athlete)).orElseThrow();
    }

    private ResultActions save(CurrentUser who, long base, String changes, String note) throws Exception {
        String body = "{\"baseVersion\": " + base + ", \"changes\": " + changes + (note == null ? "" : ", \"note\": \"" + note + "\"") + "}";
        return mvc.perform(post("/api/settings").with(user(who)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long versions() {
        return count("SELECT count(*) FROM settings_version");
    }

    @Test
    void aSaveAddsAVersionWithItsAuthorAndNoteAndLeavesTheOlderOnesAlone() throws Exception {
        var coach = login(Role.COACH, null);
        var before = settings.current();

        save(coach, before.id(), "{\"engine.reduce.share\": 0.3}", "gentler").andExpect(status().isOk())
                .andExpect(jsonPath("$.saved").value(true));

        var after = settings.current();
        assertThat(after.id()).isGreaterThan(before.id());
        assertThat(after.doubleAt("engine.reduce.share")).isEqualTo(0.3);
        assertThat(after.note()).isEqualTo("gentler");
        assertThat(count("SELECT count(*) FROM settings_version WHERE id = ? AND created_by = ?", after.id(), coach.id())).isEqualTo(1);
        assertThat(repo.find(before.id()).orElseThrow().settings()).isEqualTo(before.settings());
        mvc.perform(get("/api/settings/versions").with(user(coach))).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].version").value(after.id()))
                .andExpect(jsonPath("$[0].createdBy").value(coach.username()))
                .andExpect(jsonPath("$[0].changes[0].path").value("engine.reduce.share"))
                .andExpect(jsonPath("$[0].changes[0].to").value(0.3));
    }

    @Test
    void aSaveWithoutChangesAddsNoVersion() throws Exception {
        var coach = login(Role.COACH, null);
        long base = settings.current().id();
        long rows = versions();

        save(coach, base, "{}", null).andExpect(status().isOk()).andExpect(jsonPath("$.saved").value(false));
        save(coach, base, "{\"engine.reduce.share\": 0.250}", "same").andExpect(status().isOk())
                .andExpect(jsonPath("$.saved").value(false)).andExpect(jsonPath("$.version").value(base));

        assertThat(versions()).isEqualTo(rows);
    }

    @Test
    void aSaveOnAnOutdatedVersionIsRefused() throws Exception {
        var coach = login(Role.COACH, null);
        long base = settings.current().id();
        save(coach, base, "{\"engine.reduce.share\": 0.3}", null).andExpect(status().isOk());
        long rows = versions();

        save(coach, base, "{\"engine.reduce.share\": 0.2}", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(SettingsSaveService.CODE_OUTDATED));

        assertThat(versions()).isEqualTo(rows);
        assertThat(settings.current().doubleAt("engine.reduce.share")).isEqualTo(0.3);
    }

    @Test
    void oneInvalidValueSavesNothing() throws Exception {
        var coach = login(Role.COACH, null);
        long base = settings.current().id();
        long rows = versions();

        save(coach, base, "{\"engine.reduce.share\": 0.3, \"engine.horizonDays\": 40}", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(SettingsController.CODE_INVALID))
                .andExpect(jsonPath("$.problems[0].path").value("engine.horizonDays"))
                .andExpect(jsonPath("$.problems[0].code").value("RANGE"));

        assertThat(versions()).isEqualTo(rows);
    }

    @Test
    void theFrozenValuesCanNotBeWritten() throws Exception {
        var coach = login(Role.COACH, null);
        long base = settings.current().id();
        long rows = versions();
        for (var path : new String[] {"app.metrics.banister-male-k1", "metrics.baselineMinDays", "app.metrics.holdout-min-recovery-days",
                "holdout.minRecoveryDays", "bands.green_min"}) {
            save(coach, base, "{\"" + path + "\": 1}", null).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.problems[0].code").value("UNKNOWN"));
        }
        assertThat(versions()).isEqualTo(rows);
        mvc.perform(get("/api/settings/fixed").with(user(coach))).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].group").value("module1"))
                .andExpect(jsonPath("$[0].items[?(@.key == 'baselineMinDays')].value").value("14"))
                .andExpect(jsonPath("$[1].items[?(@.key == 'minRecoveryDays')].value").value("90"));
    }

    @Test
    void onlyTheCoachMayReadOrWrite() throws Exception {
        long a = newAthlete("Settings access");
        var athlete = login(Role.ATHLETE, a);
        long base = settings.current().id();
        long rows = versions();

        save(athlete, base, "{\"engine.reduce.share\": 0.3}", null).andExpect(status().isForbidden());
        mvc.perform(post("/api/settings/apply").with(user(athlete)).with(csrf())).andExpect(status().isForbidden());
        mvc.perform(get("/api/settings/fixed").with(user(athlete))).andExpect(status().isForbidden());
        mvc.perform(get("/api/settings/versions").with(user(athlete))).andExpect(status().isForbidden());
        mvc.perform(post("/api/settings").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());

        assertThat(versions()).isEqualTo(rows);
    }

    /** Four weeks and more of steady synthetic running up to yesterday, so there is a running ACWR near 1. */
    private void steadyRunning(long athlete, LocalDate today) {
        for (int i = 60; i >= 1; i--) {
            LocalDate date = today.minusDays(i);
            boolean run = i % 2 == 0;
            jdbc.sql("""
                    INSERT INTO day_features (athlete_id, cycle_date, feature_version, day_load_edwards, day_load_banister, run_km, has_garmin_core)
                    VALUES (?, ?, 'f3', ?, ?, ?, true)""").params(athlete, date, run ? 90 : 0, run ? 70 : 0, run ? 10 : 0).update();
            if (!run) continue;
            long act = jdbc.sql("""
                    INSERT INTO activity (athlete_id, source, source_id, sport, start_at, calendar_date, duration_s, distance_m)
                    VALUES (?, 'GARMIN', ?, 'running', ?::timestamptz, ?, 3300, 10000) RETURNING id""")
                    .params(athlete, "set-" + athlete + "-" + i, date + "T07:00:00Z", date).query(Long.class).single();
            jdbc.sql("""
                    INSERT INTO activity_load (activity_id, athlete_id, trimp_edwards, trimp_banister, method, feature_version)
                    VALUES (?, ?, 90, 70, 'stream', 'f3')""").params(act, athlete).update();
        }
    }

    @Test
    void aChangedRuleThresholdShowsInTheNextSuggestions() throws Exception {
        var coach = login(Role.COACH, null);
        long a = newAthlete("Threshold change");
        LocalDate today = signals.today(a);
        steadyRunning(a, today);
        plans.createPlan(a, new PlanRequest("Block", today.minusDays(30), today.plusDays(30), null), "MANUAL");
        plans.createSession(a, new SessionRequest(null, today.plusDays(1), "easy", null, null, "easy", BigDecimal.valueOf(5), 30, null,
                null, null, null), coach.id());
        signals.recompute(a);
        assertThat(suggestions.run(a).pending()).as("nothing to change at ACWR 1.3").isEmpty();

        long base = settings.current().id();
        save(coach, base, "{\"engine.volume.acwrThreshold\": 0.5}", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.athletes[?(@.athleteId == " + a + ")].pending").value(1));

        var pending = suggestionRepo.pending(a);
        assertThat(pending).singleElement().satisfies(p -> {
            assertThat(p.action()).isEqualTo("REDUCE");
            assertThat(p.settingsVersion()).isEqualTo(settings.current().id()).isGreaterThan(base);
            assertThat(p.inputsSnapshot().path("rule").asText()).isEqualTo("volume");
        });

        save(coach, settings.current().id(), "{\"engine.volume.acwrThreshold\": 1.3}", null).andExpect(status().isOk());
        assertThat(suggestionRepo.pending(a)).as("reset: the suggestion goes").isEmpty();
    }
}
