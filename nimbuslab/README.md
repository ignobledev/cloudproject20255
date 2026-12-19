# NimbusLab

Mini IaaS cloud-console project for Cloud Hackathon 2026, Problem 1.

## Tech stack
- Java 21+
- Spring Boot
- MongoDB Atlas (to be configured)
- React frontend (to be added)

## Run locally

```bash
./mvnw spring-boot:run
```

If Maven is installed globally:

```bash
mvn spring-boot:run
```

On Windows, use `mvnw.cmd` if the Maven wrapper is present.

## Health endpoint

```bash
curl http://localhost:8080/health
```

Expected JSON shape:

```json
{
  "roll_no": "REPLACE_WITH_YOUR_ROLL_NUMBER",
  "problem": 1,
  "commit": "local"
}
```

Set `ROLL_NO` and `GIT_COMMIT` as environment variables, or update
`src/main/resources/application.properties`.

If port 8080 is occupied, stop the process using it or temporarily change
`server.port` in `application.properties`.
