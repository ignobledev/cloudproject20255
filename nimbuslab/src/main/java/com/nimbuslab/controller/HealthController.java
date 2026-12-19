package com.nimbuslab.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class HealthController {

    @Value("${app.roll-no:REPLACE_WITH_YOUR_ROLL_NUMBER}")
    private String rollNo;

    @Value("${app.commit:local}")
    private String commit;

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "roll_no", rollNo,
                "problem", 1,
                "commit", commit
        );
    }
}
