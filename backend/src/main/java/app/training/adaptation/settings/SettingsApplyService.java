package app.training.adaptation.settings;

import app.training.adaptation.engine.SuggestionService;
import app.training.adaptation.signals.SignalService;
import app.training.athletes.AthleteRepository;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Brings every athlete up to date with the current settings (stage 2-5, ADR 0024): signals are stored per settings
 * version, so they are recomputed first, and only then are the rules run again. Settings are coach-wide, so all
 * athletes. Never part of the save's transaction: a failure here keeps the saved version and is reported.
 *
 * <p>If the signals of an athlete fail, their rules are not run: without signals the engine would expire their pending
 * suggestions and make none.
 */
@Service
public class SettingsApplyService {
    private static final Logger log = LoggerFactory.getLogger(SettingsApplyService.class);
    public static final String STEP_SIGNALS = "SIGNALS";
    public static final String STEP_SUGGESTIONS = "SUGGESTIONS";

    private final AthleteRepository athletes;
    private final SignalService signals;
    private final SuggestionService suggestions;

    public SettingsApplyService(AthleteRepository athletes, SignalService signals, SuggestionService suggestions) {
        this.athletes = athletes;
        this.signals = signals;
        this.suggestions = suggestions;
    }

    /** {@code failedStep} null = done; then {@code pending} is the number of pending suggestions now. */
    public record AthleteResult(long athleteId, String name, String failedStep, int pending) {}

    public List<AthleteResult> applyToAll() {
        var out = new ArrayList<AthleteResult>();
        for (var a : athletes.findAll()) {
            String step = STEP_SIGNALS;
            try {
                signals.recompute(a.id());
                step = STEP_SUGGESTIONS;
                var run = suggestions.run(a.id());
                out.add(new AthleteResult(a.id(), a.name(), null, run.pending().size()));
            } catch (RuntimeException e) {
                log.warn("Applying settings to athlete {} failed at {}: {}", a.id(), step, e.getClass().getSimpleName());
                out.add(new AthleteResult(a.id(), a.name(), step, 0));
            }
        }
        return out;
    }
}
