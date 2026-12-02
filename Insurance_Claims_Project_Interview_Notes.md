# Insurance Claims Management System --- Interview Notes

**Role:** Java Full Stack Developer (backend-focused)\
**Core stack:** Java, Spring Boot, Spring Data JPA, Hibernate, REST
APIs, Angular, AWS EC2 and Amazon S3.

> **Accuracy note:** Confirm the actual database engine and AWS services
> used in your project before claiming them as production
> implementation. RDS, ALB, Auto Scaling and CloudWatch are included as
> relevant architecture concepts, not assumed facts.

## 1. Project overview

The Insurance Claims Management System helps customers submit insurance
claims and allows authorized employees to review, approve, or reject
them.

The application follows different approval workflows based on policy or
claim amount and client business rules.

Examples: - ₹1 lakh: Manager approval. - ₹10 lakh: Manager → Senior
Manager approval. - ₹1 crore: Manager → Senior Manager → Head approval.

The system validates policy details, customer eligibility, mandatory
medical or survival verification, and supporting documents before a
claim proceeds.

**Main objective:** Automate claim processing, enforce business rules,
reduce manual work, and ensure claims follow the correct approval
hierarchy.

## 2. Technology stack and responsibilities

  -----------------------------------------------------------------------
  Technology                          Responsibility
  ----------------------------------- -----------------------------------
  Java                                Core programming language

  Spring Boot / Spring MVC            Backend application and REST APIs

  Spring Data JPA                     Database access

  Hibernate                           Object-relational mapping

  Angular                             Frontend application

  Relational database                 Customer, policy, claim and
                                      approval data

  AWS EC2                             Hosting the backend, if used in the
                                      actual deployment

  Amazon S3                           Storing uploaded documents

  Amazon RDS                          Managed relational database, if
                                      used

  Amazon CloudWatch                   Logs and infrastructure monitoring,
                                      if configured
  -----------------------------------------------------------------------

Do not claim a particular database engine or AWS service was used in
production unless you can confirm it.

## 3. Application architecture

The application follows a layered architecture:

1.  **Frontend --- Angular**
    -   Customer enters claim details and uploads supporting documents.
    -   Managers view claims and approve or reject them.
    -   Customers can check claim status.
2.  **Controller --- Spring Boot**
    -   Receives HTTP requests from Angular.
    -   Exposes REST endpoints.
    -   Validates request structure and delegates processing to the
        Service layer.
3.  **Service --- business logic**
    -   Validates policy status and expiry.
    -   Checks customer eligibility and required documents.
    -   Determines the approval workflow from business rules.
    -   Handles approval and rejection logic.
4.  **Repository --- Spring Data JPA**
    -   Reads and writes application data.
    -   Retrieves customer and policy details.
    -   Saves claims and updates claim status.
5.  **Database**
    -   Stores customer, policy, claim and approval information.
6.  **Amazon S3**
    -   Stores uploaded medical reports, PDFs and other attachments.
    -   The database stores the document reference or S3 object key,
        rather than the file itself.

**Typical request flow:**
`Angular → REST Controller → Service → Repository → Database`

**Document flow:** `Angular → Backend → Amazon S3`

The backend should store the S3 object key/reference against the
relevant claim in the database.

## 4. End-to-end claim processing flow

### Step 1: Customer submits a claim

The customer logs into the Angular application and enters information
such as: - Policy number - Customer details - Claim amount - Claim
reason - Medical information - Supporting documents

The frontend sends the claim data to a Spring Boot REST API.

### Step 2: Controller receives the request

The REST Controller receives the request and delegates processing to the
Service layer.

``` java
@PostMapping("/claims")
public ResponseEntity<?> submitClaim(
        @RequestBody ClaimRequest request) {

    return ResponseEntity.ok(
        claimService.submitClaim(request)
    );
}
```

### Step 3: Service layer validates the claim

The Service layer performs business validations.

**Policy status:** Check whether the policy is active.

**Policy expiry:** Compare the policy expiry date with the applicable
business date.

``` java
if (policy.getExpiryDate().isBefore(LocalDate.now())) {
    throw new RuntimeException("Policy expired");
}
```

**Coverage amount:** Check that the requested claim amount does not
exceed the policy coverage limit.

**Mandatory verification:** Check whether required medical checkups or
survival verification have been completed.

**Documents:** Check that mandatory supporting documents have been
provided.

If a mandatory validation fails, the claim should not proceed.

### Step 4: Upload documents to S3

The backend uploads medical reports and supporting files to Amazon S3,
such as: - Medical report PDF - Health verification certificate -
Survival certificate - Other supporting documents

The application stores the S3 object key or document reference in the
database.

Remember: - S3 stores the actual files. - The database stores claim
information and document references.

### Step 5: Determine the approval workflow

The Service layer checks the policy or claim amount against the client's
business rules and selects the required approval hierarchy.

  Example amount   Example approval workflow
  ---------------- ---------------------------------
  ₹1 lakh          Manager
  ₹10 lakh         Manager → Senior Manager
  ₹1 crore         Manager → Senior Manager → Head

The exact thresholds and workflow must match the client's actual
requirements.

### Step 6: Save the claim

After successful validation: - Save the claim details. - Associate the
claim with the customer and policy. - Store document references. - Set
the initial status, for example, `PENDING_MANAGER_APPROVAL`.

The claim is then available for the Manager to review.

### Step 7: Manager reviews the claim

The Manager can view customer details, policy information and uploaded
documents, then approve or reject the claim.

The frontend sends the decision to a backend API. The Service layer
validates the action and updates the database.

### Step 8: Senior Manager approval

For claims requiring another approval stage: - The claim moves to
`PENDING_SENIOR_MANAGER_APPROVAL`. - The Senior Manager reviews the
claim. - The Senior Manager approves or rejects it.

If rejected, the status becomes `REJECTED` and the workflow stops.

### Step 9: Head approval

For high-value claims, the Head performs the final approval.

The application must check that all earlier approval stages have been
completed before allowing the Head to approve.

### Step 10: Final status and payment

After all required approvals, the claim status becomes `APPROVED`.

The customer can see the updated status. Payment is a separate
subsequent process.

**Important:** Claim approval does not necessarily mean the money has
already been transferred.

## 5. Approval workflow and status transitions

Example for a ₹1 crore claim:

1.  Manager approves.
2.  Claim moves to `PENDING_SENIOR_MANAGER_APPROVAL`.
3.  Senior Manager approves.
4.  Claim moves to `PENDING_HEAD_APPROVAL`.
5.  Head approves.
6.  Claim moves to `APPROVED`.

If the Senior Manager rejects the claim, its status becomes `REJECTED`,
the rejection reason and approver details should be recorded, and the
Head approval stage is skipped.

  -----------------------------------------------------------------------------------------------
  Current status                      Allowed action          New status
  ----------------------------------- ----------------------- -----------------------------------
  `PENDING_MANAGER_APPROVAL`          Manager approves        `PENDING_SENIOR_MANAGER_APPROVAL`

  `PENDING_SENIOR_MANAGER_APPROVAL`   Senior Manager approves `PENDING_HEAD_APPROVAL`

  `PENDING_HEAD_APPROVAL`             Head approves           `APPROVED`

  Any pending stage                   Authorized approver     `REJECTED`
                                      rejects                 
  -----------------------------------------------------------------------------------------------

### How to prevent out-of-order approvals

Maintain the current approval stage or claim status. Before processing
an approval, the Service layer checks whether the requested action is
valid for the current stage and whether the logged-in user has the
required role.

Illustrative example:

``` java
if (!claim.getStatus().equals("PENDING_HEAD_APPROVAL")) {
    throw new RuntimeException("Previous approvals are incomplete");
}
```

This is a recommended implementation pattern, not confirmation of the
exact production code in your project.

## 6. Conceptual database design

A simple conceptual database could contain these tables.

### Customer

  Column            Description
  ----------------- ----------------
  `customer_id`     Primary key
  `customer_name`   Customer name
  `email`           Customer email
  `phone`           Phone number

### Policy

  Column              Description
  ------------------- --------------------
  `policy_id`         Primary key
  `customer_id`       Foreign key
  `policy_number`     Policy number
  `coverage_amount`   Maximum coverage
  `start_date`        Policy start date
  `expiry_date`       Policy expiry date
  `status`            Active / Inactive

One customer can have multiple policies.

### Claim

  Column           Description
  ---------------- ------------------------
  `claim_id`       Primary key
  `policy_id`      Foreign key
  `customer_id`    Foreign key
  `claim_amount`   Requested claim amount
  `claim_reason`   Reason for claim
  `claim_status`   Current claim status
  `created_date`   Claim submission date

### Approval history

  Column             Description
  ------------------ ---------------------------------
  `approval_id`      Primary key
  `claim_id`         Foreign key
  `approver_id`      Approver's ID
  `approval_level`   Manager / Senior Manager / Head
  `decision`         Approved / Rejected
  `remarks`          Comments
  `decision_date`    Date of decision

### Claim document

  Column            Description
  ----------------- -------------------
  `document_id`     Primary key
  `claim_id`        Foreign key
  `document_name`   Uploaded filename
  `s3_object_key`   S3 file reference
  `uploaded_date`   Upload date

**Relationships:** - Customer → Policy: One-to-Many. - Policy → Claim:
One-to-Many. - Claim → Approval History: One-to-Many. - Claim → Claim
Document: One-to-Many.

This is an illustrative schema. Explain your actual tables and
relationships if they differ.

## 7. Spring Boot layers and example code

### Controller

Handles HTTP requests and responses.

``` java
@RestController
@RequestMapping("/claims")
public class ClaimController {

    private final ClaimService claimService;

    public ClaimController(ClaimService claimService) {
        this.claimService = claimService;
    }

    @PostMapping
    public ResponseEntity<?> submitClaim(
            @RequestBody ClaimRequest request) {

        return ResponseEntity.ok(
            claimService.submitClaim(request)
        );
    }
}
```

### Service

Contains business logic and validations.

``` java
@Service
public class ClaimService {

    private final ClaimRepository claimRepository;

    public ClaimService(ClaimRepository claimRepository) {
        this.claimRepository = claimRepository;
    }

    public Claim submitClaim(ClaimRequest request) {

        Claim claim = new Claim();
        claim.setClaimAmount(request.getClaimAmount());
        claim.setStatus("PENDING_MANAGER_APPROVAL");

        return claimRepository.save(claim);
    }
}
```

### Repository

Handles database operations.

``` java
@Repository
public interface ClaimRepository
        extends JpaRepository<Claim, Long> {
}
```

These are simplified examples. A real application may include DTO
mapping, validation, exception handling, authorization and additional
business rules.

## 8. Interview questions and simple answers

### Project understanding

**Q1. Explain your project.**

"My project is an Insurance Claims Management System developed using
Java and Spring Boot. It helps customers submit insurance claims and
allows authorized employees to review, approve or reject them.

The application follows different approval workflows based on policy or
claim amounts. For example, a ₹1 lakh claim may require only Manager
approval, whereas a ₹1 crore claim requires Manager, Senior Manager and
Head approvals.

My involvement includes understanding client requirements and working on
relevant backend business logic, validations and approval workflows."

**Q2. What is the main purpose of your project?**

"The main purpose is to automate insurance claim processing, validate
customer eligibility, manage supporting documents and ensure claims
follow the correct approval hierarchy."

**Q3. What is a workflow?**

"A workflow is a sequence of business steps that an application follows
to complete a process. In my project, the approval workflow determines
which authorities must approve a claim before it reaches the final
stage."

**Q4. How does your application select the approval authority?**

"The Service layer checks the policy or claim amount against the
configured business rules. Based on that, it selects the required
approval hierarchy. For example, a ₹1 lakh claim requires Manager
approval, while a ₹1 crore claim requires Manager, Senior Manager and
Head approval."

**Q5. What happens when the client changes a policy requirement?**

"First, I understand the updated business requirement and identify the
relevant validation or workflow logic in the Service layer. Then I
modify the business logic, test the new requirement and perform
regression testing to make sure existing workflows continue to work
correctly."

### Database and validation

**Q6. How do you validate an expired policy?**

"In the Service layer, I retrieve the policy details from the database
and compare its expiry date with the applicable current date. If the
policy has expired or is inactive, I reject the claim submission."

**Q7. What if the claim amount exceeds the coverage amount?**

"I compare the requested claim amount with the policy coverage limit. If
the requested amount exceeds the allowed coverage, I reject the request
before creating the claim."

**Q8. What is the relationship between Customer and Policy?**

"It is a one-to-many relationship because one customer can have multiple
insurance policies. In the database, `customer_id` can be maintained as
a foreign key in the Policy table."

**Q9. Why do you use JPA?**

"Spring Data JPA simplifies database operations. Instead of writing
repetitive SQL queries for basic CRUD operations, we can use repository
methods such as `save`, `findById`, `findAll` and `deleteById`."

**Q10. What is Hibernate?**

"Hibernate is an ORM framework that maps Java objects to database
tables. It allows us to interact with relational databases using Java
objects instead of manually writing SQL for every operation."

### Approval workflow

**Q11. What happens if the Senior Manager rejects a claim?**

"If the Senior Manager rejects the claim, the Service layer updates its
status to `REJECTED` and stores the rejection reason and approver
details. The workflow stops, and the claim does not proceed to the
Head."

**Q12. How do you prevent the Head from approving before the Senior
Manager?**

"We maintain the current approval stage or claim status. Before
processing the Head's approval, the Service layer checks whether the
previous approval stages are completed. If not, the request is
rejected."

**Q13. What if two managers approve the same claim simultaneously?**

"We can use optimistic locking with the JPA `@Version` annotation. When
one manager updates the claim, the version number changes. If another
manager tries to update using an older version, the update fails,
preventing a conflicting update."

``` java
@Version
private Long version;
```

**Q14. What is `@Transactional`?**

"`@Transactional` manages database transactions. If an operation fails
with a qualifying exception, the transaction can roll back, preventing
partially completed database updates."

**Q15. What happens if the database update fails after approval?**

"I would check database connectivity and application logs. I would use
transaction management and exception handling to ensure that the
approval is not considered successful until the database transaction
commits successfully."

### AWS and scalability

**Q16. Why do you use Amazon S3?**

"Amazon S3 is used to store uploaded documents such as medical reports
and supporting PDFs. The database stores references to those documents,
allowing the application to retrieve them when required."

**Q17. What happens if S3 upload succeeds but the database insert
fails?**

"I would handle the database exception and log the failure. Since the
document is already uploaded to S3, I would either retry the database
operation safely or use a cleanup mechanism to delete the orphaned S3
document if the claim creation cannot be completed."

**Q18. What is EC2?**

"Amazon EC2 provides virtual servers in AWS. We can deploy and run our
Spring Boot application on EC2 instances."

**Q19. What is an Application Load Balancer?**

"An Application Load Balancer distributes incoming HTTP and HTTPS
requests across multiple healthy application instances. It improves
availability and helps distribute traffic."

**Q20. What is Auto Scaling?**

"Auto Scaling automatically increases or decreases the number of EC2
instances based on configured conditions such as CPU utilization or
demand."

**Q21. How would you handle 10,000 simultaneous users?**

"I would deploy multiple Spring Boot instances behind an Application
Load Balancer and configure EC2 Auto Scaling. I would also optimize
database queries, use connection pooling, introduce caching where
appropriate and monitor application performance through CloudWatch."

### JWT and Spring Security

**Q22. What is JWT?**

"JWT stands for JSON Web Token. It is used for authentication and
securely transmitting claims between the client and server. After login,
the application generates a token that the frontend sends with
subsequent API requests."

**Q23. Why doesn't a user need to log in again when another EC2 instance
handles their request?**

"JWT is stateless. Any application instance can validate the token using
the same signing key or compatible public-key configuration. Therefore,
the user doesn't need to log in again as long as the token is valid and
has not expired."

**Q24. What happens if a CUSTOMER tries to access an ADMIN API?**

"Spring Security checks the user's roles and permissions. If the user
has the CUSTOMER role but the endpoint requires the ADMIN role, the
application returns 403 Forbidden."

**Q25. Can a user change their role from CUSTOMER to ADMIN by modifying
the JWT?**

"No. JWT contains a digital signature. If someone modifies the role
inside the token, signature validation fails because they cannot
generate a valid signature without the signing key."

**Q26. What is the difference between authentication and
authorization?**

-   Authentication verifies who the user is.
-   Authorization verifies what the user is allowed to access.

## 9. Additional real-world scenarios

  -----------------------------------------------------------------------
  Interview question                  Simple answer
  ----------------------------------- -----------------------------------
  What if the customer submits the    Use business duplicate checks, a
  same claim twice?                   database constraint and an
                                      idempotency key where appropriate.

  What if a policy expires during     Define the applicable eligibility
  claim processing?                   date and validate the policy
                                      against that business rule.

  What if the Manager rejects a       Update status to `REJECTED` and
  claim?                              stop the workflow.

  What if a customer uploads an       Validate file type, size and
  invalid PDF?                        content before accepting it.

  What if S3 is unavailable?          Handle the exception, log it and
                                      return a failure response or retry
                                      safely.

  What if the application crashes     Recover the claim state from the
  during approval?                    database and allow a safe retry
                                      where appropriate.

  What if a customer changes the      Revalidate the amount against
  claim amount?                       policy coverage and applicable
                                      workflow rules.

  How do you track who approved a     Maintain approval history with
  claim?                              approver ID, decision, timestamp
                                      and remarks.

  How do you improve database         Use indexing, query optimization,
  performance?                        pagination and connection pooling.

  How do you monitor errors?          Use CloudWatch logs and metrics,
                                      along with application-level
                                      logging.
  -----------------------------------------------------------------------

## 10. Spring Boot annotations to remember

  Annotation          Purpose
  ------------------- ---------------------------------------
  `@RestController`   Defines a REST controller
  `@RequestMapping`   Defines an API base path
  `@GetMapping`       Handles GET requests
  `@PostMapping`      Handles POST requests
  `@PutMapping`       Handles PUT requests
  `@DeleteMapping`    Handles DELETE requests
  `@Service`          Defines a service component
  `@Repository`       Defines a repository component
  `@Entity`           Maps a Java class to a database table
  `@Id`               Defines the primary key
  `@GeneratedValue`   Generates a primary key
  `@ManyToOne`        Defines a many-to-one relationship
  `@OneToMany`        Defines a one-to-many relationship
  `@Transactional`    Manages database transactions
  `@Autowired`        Injects dependencies
  `@PreAuthorize`     Applies method-level authorization
  `@Version`          Enables optimistic locking

## 11. How to explain your actual work

A possible answer, if it accurately reflects your contribution:

"In my project, I work on backend development using Java and Spring
Boot.

The project has different insurance business requirements, and these
requirements change periodically based on client policies.

My involvement includes understanding the requirements, identifying the
relevant business logic in the Service layer, implementing changes to
validations and approval workflows, and ensuring that existing
functionality continues to work.

For example, when a policy verification requirement changed from an
annual frequency to every six months, the corresponding validation logic
needed to be updated.

I also understand the complete claim processing flow, from customer
submission and document upload to approval and status updates."

Only describe features you personally worked on as your own
implementation. If you supported, tested or understood a feature rather
than coding it, explain that distinction honestly.

## 12. Quick revision glossary

  -----------------------------------------------------------------------
  Term                                Meaning
  ----------------------------------- -----------------------------------
  REST API                            Interface for communication between
                                      frontend and backend

  DTO                                 Data Transfer Object

  ORM                                 Object Relational Mapping

  JPA                                 Java Persistence API

  Hibernate                           ORM implementation

  Repository                          Database access layer

  Service                             Business logic layer

  Controller                          Request handling layer

  Transaction                         Group of database operations

  Rollback                            Undo uncommitted database changes

  Optimistic locking                  Prevents conflicting concurrent
                                      updates

  JWT                                 JSON Web Token

  Stateless                           Server does not need to maintain a
                                      session for each authenticated user

  S3                                  Object storage service

  EC2                                 Virtual server in AWS

  RDS                                 Managed relational database

  ALB                                 Application Load Balancer

  Auto Scaling                        Automatically adjusts EC2 instance
                                      count

  CloudWatch                          AWS monitoring and logging service
  -----------------------------------------------------------------------

## 13. Preparation checklist

### Project explanation

-   [ ] Explain the project in 1--2 minutes.
-   [ ] Explain the complete claim lifecycle.
-   [ ] Explain the approval workflow.
-   [ ] Explain your personal contribution.

### Spring Boot

-   [ ] Controller-Service-Repository architecture.
-   [ ] Dependency Injection and IoC.
-   [ ] JPA and Hibernate.
-   [ ] `@Transactional` and exception handling.
-   [ ] Entity relationships.

### Business scenarios

-   [ ] Policy expiry validation.
-   [ ] Coverage amount validation.
-   [ ] Duplicate claim submission.
-   [ ] Approval rejection.
-   [ ] Concurrent approvals.
-   [ ] Database failure.

### AWS

-   [ ] EC2.
-   [ ] S3.
-   [ ] RDS.
-   [ ] ALB.
-   [ ] Auto Scaling.
-   [ ] CloudWatch.

### Security

-   [ ] JWT generation and validation.
-   [ ] Authentication vs authorization.
-   [ ] Role-based access control.
-   [ ] 401 vs 403.
-   [ ] JWT signature verification.

## 14. Assessment from our practice session

Your earlier project-related practice score was approximately **3.8/5**.

  Area                       Assessment
  -------------------------- -----------------
  Project understanding      Good
  Business workflow          Good
  Spring Boot architecture   Good foundation
  AWS knowledge              Needs revision
  Exception handling         Needs practice
  Database scenarios         Needs practice
  Communication              Improving

### Final preparation advice

Prioritize the project overview, end-to-end claim flow, approval
workflow, Spring Boot layers and failure-handling scenarios. Be able to
explain the claim lifecycle without looking at notes, then practise the
technical follow-up questions.

Do not memorize every answer word for word. Understand the flow,
remember the important technical terms, and explain them naturally.
