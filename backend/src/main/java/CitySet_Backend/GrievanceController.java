package CitySet_Backend;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/grievances")
@CrossOrigin(origins = "http://localhost:5173")
public class GrievanceController {

    private final GrievanceRepository grievanceRepository;
    private final GrievanceMediaRepository grievanceMediaRepository;

    private final Path uploadDirectory = Paths.get("uploads");

    public GrievanceController(
            GrievanceRepository grievanceRepository,
            GrievanceMediaRepository grievanceMediaRepository) {

        this.grievanceRepository = grievanceRepository;
        this.grievanceMediaRepository = grievanceMediaRepository;

        try {
            Files.createDirectories(uploadDirectory);
        } catch (IOException e) {
            throw new RuntimeException(
                    "Could not create upload directory.", e);
        }
    }

    @GetMapping
    public List<Grievance> getAllGrievances() {

        updateDeadlinesAndOverdueStatus();

        return grievanceRepository.findAll();
    }

    @PostMapping
    public Grievance createGrievance(
            @RequestBody Grievance grievance) {

        LocalDateTime now = LocalDateTime.now();

        grievance.setCreatedAt(now);

        int deadlineHours = getDeadlineHours(
                grievance.getPriority());

        grievance.setDeadline(
                now.plusHours(deadlineHours));

        if (grievance.getStatus() == null
                || grievance.getStatus().isBlank()) {

            grievance.setStatus("Pending");
        }

        grievance.setActionRequired(true);
        grievance.setOverdue(false);

        return grievanceRepository.save(grievance);
    }

    @PostMapping(
            value = "/{id}/media",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadMedia(
            @PathVariable Long id,
            @RequestParam("files") MultipartFile[] files) {

        try {

            Grievance grievance = grievanceRepository
                    .findById(id)
                    .orElseThrow(() ->
                            new RuntimeException(
                                    "Grievance not found"));

            if (files == null || files.length == 0) {

                return ResponseEntity
                        .badRequest()
                        .body("No files were uploaded.");
            }

            if (files.length > 3) {

                return ResponseEntity
                        .badRequest()
                        .body("Maximum 3 files are allowed.");
            }

            for (MultipartFile file : files) {

                if (file.isEmpty()) {
                    continue;
                }

                String contentType = file.getContentType();

                if (contentType == null
                        || (!contentType.startsWith("image/")
                        && !contentType.equals("video/mp4"))) {

                    return ResponseEntity
                            .badRequest()
                            .body(
                                    "Only images and MP4 videos are allowed.");
                }

                if (file.getSize() > 20 * 1024 * 1024) {

                    return ResponseEntity
                            .badRequest()
                            .body(
                                    "Each file must be smaller than 20 MB.");
                }

                String originalFileName =
                        file.getOriginalFilename();

                String safeFileName =
                        UUID.randomUUID()
                                + "_"
                                + sanitizeFileName(
                                        originalFileName);

                Path filePath =
                        uploadDirectory.resolve(safeFileName);

                Files.copy(
                        file.getInputStream(),
                        filePath);

                GrievanceMedia media =
                        new GrievanceMedia();

                media.setFileName(originalFileName);
                media.setFileType(contentType);

                media.setFilePath(
                        "/uploads/" + safeFileName);

                media.setGrievance(grievance);

                grievanceMediaRepository.save(media);
            }

            return ResponseEntity.ok(
                    grievanceMediaRepository
                            .findByGrievanceId(id));

        } catch (IOException e) {

            return ResponseEntity
                    .status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(
                            "Failed to save uploaded files.");
        }
    }

    @GetMapping("/{id}/media")
    public List<GrievanceMedia> getGrievanceMedia(
            @PathVariable Long id) {

        return grievanceMediaRepository
                .findByGrievanceId(id);
    }

    @PutMapping("/{id}/status")
    public Grievance updateStatus(
            @PathVariable Long id,
            @RequestParam String status) {

        Grievance grievance = grievanceRepository
                .findById(id)
                .orElseThrow(() ->
                        new RuntimeException(
                                "Grievance not found"));

        grievance.setStatus(status);

        /*
         * If authority starts working on the grievance,
         * it is no longer waiting for initial action.
         */
        if ("In Progress".equalsIgnoreCase(status)) {

            grievance.setActionRequired(false);
        }

        /*
         * Resolved grievances are completely finished.
         */
        if ("Resolved".equalsIgnoreCase(status)) {

            grievance.setActionRequired(false);
            grievance.setOverdue(false);
        }

        /*
         * Pending grievances require authority action.
         */
        if ("Pending".equalsIgnoreCase(status)) {

            grievance.setActionRequired(true);

            if (grievance.getDeadline() != null
                    && LocalDateTime.now()
                    .isAfter(grievance.getDeadline())) {

                grievance.setOverdue(true);
            } else {

                grievance.setOverdue(false);
            }
        }

        return grievanceRepository.save(grievance);
    }

    @DeleteMapping("/{id}")
    public void deleteGrievance(
            @PathVariable Long id) {

        grievanceRepository.deleteById(id);
    }

    /*
     * SLA rules.
     */
    private int getDeadlineHours(String priority) {

        if (priority == null) {
            return 168;
        }

        switch (priority.toLowerCase()) {

            case "critical":
                return 6;

            case "high":
                return 24;

            case "medium":
                return 72;

            case "low":
                return 168;

            default:
                return 168;
        }
    }

    /*
     * Updates deadlines and overdue status for ALL grievances.
     *
     * This also handles old grievances that were created
     * before the deadline feature existed.
     */
    private void updateDeadlinesAndOverdueStatus() {

        List<Grievance> grievances =
                grievanceRepository.findAll();

        LocalDateTime now =
                LocalDateTime.now();

        boolean changesMade = false;

        for (Grievance grievance : grievances) {

            /*
             * OLD GRIEVANCE:
             * If it has no deadline, create one using its
             * original creation time and priority.
             */
            if (grievance.getDeadline() == null
                    && grievance.getCreatedAt() != null) {

                int deadlineHours =
                        getDeadlineHours(
                                grievance.getPriority());

                grievance.setDeadline(
                        grievance.getCreatedAt()
                                .plusHours(deadlineHours));

                changesMade = true;
            }

            /*
             * Resolved grievances are always considered complete.
             */
            if ("Resolved".equalsIgnoreCase(
                    grievance.getStatus())) {

                if (grievance.isOverdue()) {
                    grievance.setOverdue(false);
                    changesMade = true;
                }

                if (grievance.isActionRequired()) {
                    grievance.setActionRequired(false);
                    changesMade = true;
                }

                continue;
            }

            /*
             * In Progress grievances are already being handled.
             */
            if ("In Progress".equalsIgnoreCase(
                    grievance.getStatus())) {

                if (grievance.isActionRequired()) {
                    grievance.setActionRequired(false);
                    changesMade = true;
                }
            }

            /*
             * Pending grievances require authority action.
             */
            if ("Pending".equalsIgnoreCase(
                    grievance.getStatus())) {

                if (!grievance.isActionRequired()) {
                    grievance.setActionRequired(true);
                    changesMade = true;
                }
            }

            /*
             * Determine whether the deadline has been crossed.
             */
            if (grievance.getDeadline() != null) {

                boolean shouldBeOverdue =
                        now.isAfter(
                                grievance.getDeadline());

                if (grievance.isOverdue()
                        != shouldBeOverdue) {

                    grievance.setOverdue(
                            shouldBeOverdue);

                    changesMade = true;
                }

                /*
                 * If a non-resolved grievance is overdue,
                 * authority action is required.
                 */
                if (shouldBeOverdue
                        && !grievance.isActionRequired()) {

                    grievance.setActionRequired(true);

                    changesMade = true;
                }
            }
        }

        /*
         * Only write to MySQL if something actually changed.
         */
        if (changesMade) {
            grievanceRepository.saveAll(grievances);
        }
    }

    private String sanitizeFileName(
            String fileName) {

        if (fileName == null
                || fileName.isBlank()) {

            return "uploaded-file";
        }

        return Paths.get(fileName)
                .getFileName()
                .toString()
                .replaceAll(
                        "[^a-zA-Z0-9._-]",
                        "_");
    }
}