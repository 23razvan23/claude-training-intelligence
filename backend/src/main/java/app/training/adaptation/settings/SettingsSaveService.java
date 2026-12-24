package app.training.adaptation.settings;

import app.training.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Saves the coach's changes as a new settings version (stage 2-5, ADR 0024). Versions are only ever added. A save made
 * on an outdated version is refused, and a save that changes nothing adds no version.
 */
@Service
public class SettingsSaveService {
    public static final String CODE_OUTDATED = "SETTINGS_OUTDATED";

    private final SettingsRepository repo;
    private final SettingsService settings;

    public SettingsSaveService(SettingsRepository repo, SettingsService settings) {
        this.repo = repo;
        this.settings = settings;
    }

    /** {@code version}: the current version afterwards; {@code changed}: empty when nothing was saved. */
    public record Saved(long version, List<String> changed, List<SettingsValidator.Problem> problems) {}

    @Transactional
    public Saved save(long baseVersion, Map<String, JsonNode> changes, String note, Long userId) {
        repo.lockForWrite(); // two saves at once: the second sees the first's version
        var current = settings.current();
        if (current.id() != baseVersion)
            throw new ApiException(HttpStatus.CONFLICT, "The settings were changed in the meantime (now version " + current.id()
                    + "). Reload and make your changes again.", CODE_OUTDATED);
        var result = SettingsValidator.apply((ObjectNode) current.settings(), changes);
        if (!result.problems().isEmpty() || result.changed().isEmpty()) return new Saved(current.id(), List.of(), result.problems());
        long id = repo.insert(result.document(), note, userId);
        return new Saved(id, result.changed(), List.of());
    }
}
