package example.atlas.api;

import java.net.InetAddress;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.boot.SpringBootVersion;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ApiController {

    private final GameWebSocketHandler webSocketHandler;

    public ApiController(GameWebSocketHandler webSocketHandler) {
        this.webSocketHandler = webSocketHandler;
    }

    @GetMapping("/hello")
    public Map<String, Object> hello(@RequestParam(defaultValue = "Atlas") String name) {
        String displayName = name == null || name.isBlank() ? "Atlas" : name.trim();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("service", "spring-api");
        body.put("framework", "Spring Boot " + SpringBootVersion.getVersion());
        body.put("java", System.getProperty("java.version"));
        body.put("hostname", hostname());
        body.put("message", "Hello, " + displayName + "!");
        body.put("time", Instant.now().toString());
        return body;
    }

    @GetMapping("/time")
    public Map<String, Object> time() {
        return Map.of(
            "service", "spring-api",
            "hostname", hostname(),
            "time", Instant.now().toString()
        );
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok", "service", "spring-api");
    }

    @GetMapping("/config")
    public Map<String, Object> config() {
        return Map.of(
            "realtime", Map.of(
                "driver", "native",
                "path", "/ws"
            )
        );
    }

    @PostMapping("/broadcast")
    public Map<String, Object> broadcast(@RequestBody BroadcastRequest request) {
        String message = request.message() == null ? "" : request.message().trim();
        if (message.isEmpty() || message.length() > 200) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "message is required and must be at most 200 characters"
            );
        }
        String client = request.client() == null || request.client().isBlank()
            ? "anonymous"
            : request.client().trim();
        String at = Instant.now().toString();

        webSocketHandler.broadcast("GameUpdated", message, client, at);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "broadcast");
        body.put("service", "spring-api");
        body.put("event", "GameUpdated");
        body.put("at", at);
        return body;
    }

    private String hostname() {
        try {
            return InetAddress.getLocalHost().getHostName();
        } catch (Exception exception) {
            return "unknown";
        }
    }
}
