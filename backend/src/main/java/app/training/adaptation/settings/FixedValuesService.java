package app.training.adaptation.settings;

import app.training.adaptation.checkin.CheckinProperties;
import app.training.garmin.GarminSyncProperties;
import app.training.metrics.MetricsProperties;
import app.training.metrics.MetricsRepository;
import app.training.metrics.today.TodayProperties;
import app.training.metrics.trends.TrendsProperties;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * The [configurable] values that are not in the settings store, to be shown only (stage 2-5, ADR 0024): Module 1's
 * scoring constants and the live holdout's pass marks (frozen, ADR 0008 and 0009), and the other values of
 * application.yml. This class only reads; no endpoint writes any of them. Secrets are never listed.
 */
@Service
public class FixedValuesService {
    private final MetricsProperties metrics;
    private final MetricsRepository models;
    private final TodayProperties today;
    private final TrendsProperties trends;
    private final CheckinProperties checkin;
    private final GarminSyncProperties sync;
    private final int rpeDivisor;
    private final long matchToleranceSeconds;

    public FixedValuesService(MetricsProperties metrics, MetricsRepository models, TodayProperties today, TrendsProperties trends,
                              CheckinProperties checkin, GarminSyncProperties sync,
                              @Value("${app.checkin.garmin-rpe-divisor:10}") int rpeDivisor,
                              @Value("${app.import.activity-match-tolerance-seconds:120}") long matchToleranceSeconds) {
        this.metrics = metrics;
        this.models = models;
        this.today = today;
        this.trends = trends;
        this.checkin = checkin;
        this.sync = sync;
        this.rpeDivisor = rpeDivisor;
        this.matchToleranceSeconds = matchToleranceSeconds;
    }

    /** {@code key} is what the screen translates; {@code value} is text, ready to show. */
    public record Item(String key, String value) {}

    /** {@code group}: module1, holdout or app. */
    public record Group(String group, List<Item> items) {}

    /** {@code athleteId} picks whose ACTIVE model and pass marks are shown; null shows the app-wide values only. */
    public List<Group> read(Long athleteId) {
        var module1 = new LinkedHashMap<String, Object>();
        var holdout = new LinkedHashMap<String, Object>();
        var model = athleteId == null ? null : models.active(athleteId).orElse(null);
        if (model != null) {
            module1.put("activeModel", model.version());
            var bands = model.coefficients().path("bands");
            if (bands.has("green_min")) module1.put("greenMin", bands.get("green_min").asText());
            if (bands.has("red_max")) module1.put("redMax", bands.get("red_max").asText());
        }
        module1.put("featureVersion", metrics.featureVersion());
        module1.put("banisterMale", metrics.banisterMaleK1() + " / " + metrics.banisterMaleK2());
        module1.put("banisterFemale", metrics.banisterFemaleK1() + " / " + metrics.banisterFemaleK2());
        module1.put("edwardsZoneFloors", join(metrics.edwardsZoneFloors()));
        module1.put("hrrZoneFloors", join(metrics.hrrZoneFloors()));
        module1.put("maxSampleGapSeconds", metrics.maxSampleGapSeconds());
        module1.put("monitoringMaxGapSeconds", metrics.monitoringMaxGapSeconds());
        module1.put("baselineWindowDays", metrics.baselineWindowDays());
        module1.put("baselineMinDays", metrics.baselineMinDays());

        if (model != null && model.holdoutTargets() != null && model.holdoutTargets().isObject())
            model.holdoutTargets().properties()
                    .forEach(e -> holdout.put("mark." + e.getKey(), e.getValue().asText()));
        holdout.put("minRecoveryDays", metrics.holdoutMinRecoveryDays());
        holdout.put("confidence", metrics.holdoutConfidence());
        holdout.put("whoopEnd", metrics.holdoutWhoopEnd());
        holdout.put("rollingDays", metrics.holdoutRollingDays());

        var app = new LinkedHashMap<String, Object>();
        app.put("strainTargetWindowDays", today.strainTargetWindowDays());
        app.put("strainTargetMinDays", today.strainTargetMinDays());
        app.put("strainTargetGreen", join(today.greenPercentiles()));
        app.put("strainTargetYellow", join(today.yellowPercentiles()));
        app.put("strainTargetRed", join(today.redPercentiles()));
        app.put("trendsHistoryDays", trends.historyDays());
        app.put("trendsWarmupDays", trends.warmupDays());
        app.put("checkinMaxBackdateDays", checkin.maxBackdateDays());
        app.put("garminRpeDivisor", rpeDivisor);
        app.put("activityMatchToleranceSeconds", matchToleranceSeconds);
        app.put("syncRefetchDays", sync.refetchDays());
        app.put("syncRetryDelaysMinutes", join(sync.retryDelaysMinutes()));
        app.put("syncMorningTime", sync.morningTime());

        return List.of(group("module1", module1), group("holdout", holdout), group("app", app));
    }

    private static Group group(String name, Map<String, Object> values) {
        var items = new ArrayList<Item>();
        values.forEach((k, v) -> items.add(new Item(k, String.valueOf(v))));
        return new Group(name, items);
    }

    private static String join(List<?> values) {
        return String.join(", ", values.stream().map(String::valueOf).toList());
    }
}
