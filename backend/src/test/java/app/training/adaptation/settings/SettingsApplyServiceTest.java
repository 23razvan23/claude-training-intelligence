package app.training.adaptation.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import app.training.adaptation.engine.SuggestionService;
import app.training.adaptation.signals.SignalService;
import app.training.athletes.Athlete;
import app.training.athletes.AthleteRepository;
import java.util.List;
import org.junit.jupiter.api.Test;

/** A recompute that fails after a save (stage 2-5, ADR 0024): reported per athlete, and the rules not run without signals. */
class SettingsApplyServiceTest {

    private static Athlete athlete(long id, String name) {
        var a = mock(Athlete.class);
        when(a.id()).thenReturn(id);
        when(a.name()).thenReturn(name);
        return a;
    }

    @Test
    void oneAthletesFailureIsReportedAndTheOthersAreStillDone() {
        var athletes = mock(AthleteRepository.class);
        var signals = mock(SignalService.class);
        var suggestions = mock(SuggestionService.class);
        var broken = athlete(1, "Broken");
        var fine = athlete(2, "Fine");
        when(athletes.findAll()).thenReturn(List.of(broken, fine));
        when(signals.recompute(1L)).thenThrow(new IllegalStateException("synthetic"));
        var run = mock(SuggestionService.RunOutcome.class);
        when(run.pending()).thenReturn(List.of());
        when(suggestions.run(2L)).thenReturn(run);

        var out = new SettingsApplyService(athletes, signals, suggestions).applyToAll();

        assertThat(out).containsExactly(
                new SettingsApplyService.AthleteResult(1, "Broken", SettingsApplyService.STEP_SIGNALS, 0),
                new SettingsApplyService.AthleteResult(2, "Fine", null, 0));
        verify(suggestions, never()).run(1L);
    }

    @Test
    void aFailingRulesRunIsReportedAsSuch() {
        var athletes = mock(AthleteRepository.class);
        var suggestions = mock(SuggestionService.class);
        var a = athlete(1, "Rules");
        when(athletes.findAll()).thenReturn(List.of(a));
        when(suggestions.run(anyLong())).thenThrow(new IllegalStateException("synthetic"));

        var out = new SettingsApplyService(athletes, mock(SignalService.class), suggestions).applyToAll();

        assertThat(out).extracting(SettingsApplyService.AthleteResult::failedStep).containsExactly(SettingsApplyService.STEP_SUGGESTIONS);
    }
}
