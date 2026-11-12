package CitySet_Backend;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class EscalationScheduler {

    private final GrievanceRepository grievanceRepository;

    public EscalationScheduler(GrievanceRepository grievanceRepository) {
        this.grievanceRepository = grievanceRepository;
    }

    @Scheduled(fixedRate = 60000)
    public void checkDeadlines() {

        List<Grievance> grievances = grievanceRepository.findAll();

        LocalDateTime now = LocalDateTime.now();

        for (Grievance grievance : grievances) {

            if (grievance.getDeadline() == null) {
                continue;
            }

            // Resolved grievances need no further action
            if ("Resolved".equalsIgnoreCase(grievance.getStatus())) {
                grievance.setOverdue(false);
                grievance.setActionRequired(false);
                continue;
            }

            // Deadline has passed
            if (now.isAfter(grievance.getDeadline())) {

                if (!grievance.isOverdue()) {
                    System.out.println(
                        "ESCALATION: Grievance #" +
                        grievance.getId() +
                        " is overdue and requires authority action."
                    );
                }

                grievance.setOverdue(true);
                grievance.setActionRequired(true);

                // Escalation levels: 1 → 2 → 3
                if (grievance.getEscalationLevel() < 3) {
                    grievance.setEscalationLevel(
                        grievance.getEscalationLevel() + 1
                    );
                }

            } else {

                grievance.setOverdue(false);
            }
        }

        grievanceRepository.saveAll(grievances);

        System.out.println(
            "Deadline check completed at " + now
        );
    }
}