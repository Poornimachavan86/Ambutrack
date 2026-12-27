# MediRoute Real-Time Project Working Plan

## Approved cloud-provider update

The production cloud provider for MediRoute is **AWS Amplify Gen 3**, not
Supabase or a separate frontend/backend hosting stack.

The deployment target is:

- AWS Amplify Gen 3 hosting
- Amplify managed PostgreSQL
- Amplify managed auth
- Amplify PostgREST-compatible Data API
- AWS CLI `aws amplifygen3` deployment
- GitHub repository deployment
- GSAP for interface animation
- Power BI for management reporting
- Wokwi only for synthetic test traffic

The project must not store credentials in the repository. `.env` files,
database passwords, publishable keys used only as local values, AWS credentials,
GitHub tokens, and Node-RED secrets must stay outside Git.

AWS Amplify Gen 3 is the source of truth for the production database and auth.
The Flask/Supabase implementation is a legacy local prototype and must not be
presented as the production architecture.

## 1. Purpose of this document

This document defines the required working plan for turning MediRoute from a
college-demo interface into a credible real-time emergency-response prototype.

This is a **planning document only**. No application code, database, UI, or
infrastructure changes should be made until this plan is reviewed and approved.

## 2. Core product decisions

### 2.1 Public emergency request

A person involved in a road accident must not be required to create an account,
remember a password, or navigate several screens before requesting help.

The public flow will be:

1. Open the public MediRoute emergency page.
2. Press one large **Request Emergency Help** button.
3. The browser asks for location permission.
4. The browser sends the current coordinates to the backend.
5. The backend creates the emergency and attempts automatic dispatch.
6. The public screen shows:
   - Emergency request ID
   - Current status
   - Assigned ambulance number
   - Live ambulance location
   - Estimated arrival time
   - A phone fallback option

The public page is a fallback and convenience channel. It does not replace
calling the local emergency number, such as 112/911.

### 2.2 Synthetic data versus real project behavior

Synthetic data is allowed only for development, testing, and demonstrations.

- Synthetic data must be clearly isolated by environment.
- Production screens must not contain words such as "demo", "fake", "sample",
  "simulation-only", or "do not enter real information".
- Synthetic ambulance movement may be used in a test environment.
- The application behavior, APIs, database, security, UI, and operational
  workflows must be the same as the production behavior.
- Synthetic data must never be presented as real patient, hospital, or
  emergency-service information.

### 2.3 Protected operational roles

The following roles must have separate dashboards and separate permissions:

| Role | Primary actions |
|---|---|
| Patient/Public | Request emergency help and track only their own emergency |
| Driver | View only assigned jobs, navigate, update journey status |
| Hospital | View only relevant incoming patients and update capacity/readiness |
| Admin | Monitor fleet, emergencies, hospitals, users, analytics, and alerts |

No role may see another role's administrative controls or unrelated records.

## 3. Current problems to fix

The current screenshots show the following issues:

1. The patient page contains demo wording and unnecessary login friction.
2. The UI is visually inconsistent and lacks a premium, cohesive design system.
3. There is no visible logout/sign-out control.
4. Admin navigation contains patient-only actions.
5. Driver dashboard does not show a complete assigned-job workflow.
6. Driver journey updates are not a convincing real-time operational flow.
7. Hospital dashboard is not a complete personal hospital workspace.
8. Analytics is limited and does not provide enough operational insight.
9. The live map does not clearly demonstrate real GPS movement.
10. The Wokwi simulator is not explained as a test replacement for real hardware.
11. ThingsBoard and Power BI are not integrated into a clear operational data
    flow.
12. There is no clear permission model for patient, driver, hospital, and admin.
13. Button response time and repeated API calls are not suitable for traffic.
14. The current UI looks like a prototype rather than a sellable product.

## 4. Target system architecture

### 4.1 Runtime components

```text
Public patient browser
        |
        | HTTPS
        v
React public emergency page
        |
        | REST API
        v
Flask backend
        |
        +--> Supabase PostgreSQL / Auth / Realtime
        |
        +--> OSRM or production routing provider
        |
        +--> Notifications / alerts

Real ESP32 ambulance hardware
        |
        | GPS + cellular network
        v
MQTT broker over TLS
        |
        +--> Node-RED integration
        |       |
        |       +--> Flask telemetry API
        |       +--> ThingsBoard monitoring
        |
        +--> Supabase realtime updates

Admin / Driver / Hospital React dashboards
        |
        +--> Flask protected APIs
        +--> Supabase Auth
        +--> Supabase Realtime

Power BI
        |
        +--> Supabase reporting views
```

### 4.2 Component responsibility

- React: user interface and browser interactions.
- Flask: business rules, authorization, dispatch, validation, and audit.
- Supabase PostgreSQL: permanent application data.
- Supabase Auth: account authentication and role claims.
- Supabase Realtime: low-latency dashboard updates.
- MQTT broker: device telemetry transport.
- Node-RED: integration and routing between MQTT, Flask, and ThingsBoard.
- ThingsBoard: IoT device monitoring and telemetry visualization.
- Power BI: management reporting and historical analytics.
- Wokwi: test-only simulator that replaces real hardware during development.

## 5. Real ambulance hardware architecture

### 5.1 Hardware used in a real vehicle

The real ambulance unit should contain:

- ESP32 or a cellular-enabled microcontroller
- GPS module
- Cellular modem or LTE/NB-IoT module
- Power supply and battery backup
- Optional accelerometer
- Optional ignition signal
- Secure device credentials

### 5.2 Hardware behavior

The device should:

1. Obtain GPS coordinates.
2. Validate GPS accuracy and timestamp.
3. Generate a device heartbeat.
4. Publish telemetry over MQTT/TLS.
5. Retry failed network requests.
6. Store recent readings locally when offline.
7. Resume and send buffered readings when connectivity returns.
8. Never contain the Supabase service-role key.
9. Never contain a private database password.

### 5.3 Wokwi simulator

Wokwi is a test-only simulator. It is not the real vehicle hardware.

The simulator should publish the same JSON contract used by real hardware:

```json
{
  "ambulance_id": "AMB001",
  "latitude": 17.385,
  "longitude": 78.4867,
  "speed": 32.5,
  "battery": 94,
  "gps_accuracy": 4.2,
  "recorded_at": "2026-12-27T08:00:00Z"
}
```

The real ESP32 and Wokwi must both use the same MQTT topic and payload contract.

## 6. Public SOS workflow

### 6.1 Public page

The public page should contain:

- A prominent one-tap emergency button.
- A clear emergency phone fallback.
- A short explanation of location permission.
- A compact status card after submission.
- No login requirement.
- No demo wording in production.
- No complex form before the SOS action.

### 6.2 Optional information

Only optional information should be collected after the emergency request:

- Emergency category
- Short description
- Contact phone
- Patient count

The request must not wait for these fields.

### 6.3 Backend behavior

The backend should:

1. Validate coordinates.
2. Create an emergency record.
3. Save the patient/public request identifier.
4. Find eligible available ambulances.
5. Exclude stale GPS records.
6. Calculate route ETA.
7. Reserve the best ambulance atomically.
8. Return the emergency ID and assignment status.
9. Notify the assigned driver.
10. Notify the admin if no ambulance is available.

The backend must never falsely display an assigned ambulance when no ambulance
was reserved.

## 7. Automatic ambulance assignment

### 7.1 Candidate rules

An ambulance is eligible only if:

- Status is available.
- GPS location is recent.
- GPS accuracy is acceptable.
- Device is online.
- Ambulance is not already reserved.
- Ambulance is suitable for the emergency category.

### 7.2 Selection rules

The initial prototype should use:

- Road route ETA from OSRM or another routing provider.
- Current ambulance location.
- Current speed and traffic estimate where available.
- Ambulance suitability.
- Atomic database reservation.

Straight-line distance alone is not sufficient.

### 7.3 Concurrency

Two simultaneous emergencies must not reserve the same ambulance.

The database must use:

- Atomic RPC/function reservation.
- Row locking or `FOR UPDATE SKIP LOCKED`.
- A transaction.
- A unique active assignment constraint.

## 8. Role-specific dashboards

### 8.1 Patient/public dashboard

The patient page should show only:

- Their latest emergency.
- Current status.
- Assigned ambulance.
- Live ambulance location.
- ETA.
- Journey status.
- Emergency phone fallback.
- A logout button only if the patient has a real account.

The patient page must not show admin fleet controls or hospital controls.

### 8.2 Driver dashboard

The driver dashboard should show:

- The driver's own assigned jobs.
- Emergency location.
- Patient location.
- Hospital destination.
- Route and ETA.
- Live GPS status.
- Assignment acceptance.
- Journey actions:
  - Accept assignment
  - Start journey
  - Reached incident
  - Patient picked up
  - Reached hospital
  - Complete journey
- The active journey must update automatically from the backend.

The driver must not be able to update another driver's assignment.

### 8.3 Hospital dashboard

The hospital dashboard should show:

- The hospital's own incoming emergencies.
- Patient/incident location.
- Assigned ambulance.
- Estimated arrival.
- Hospital capacity and readiness.
- Accept/reject response.
- Ready-for-arrival state.
- Historical hospital responses.

The hospital dashboard must not show unrelated hospital data.

### 8.4 Admin dashboard

The admin dashboard should show:

- Live fleet map.
- Available, assigned, offline, maintenance, and stale units.
- Active emergency queue.
- Pending unassigned emergencies.
- Average dispatch time.
- Average response time.
- Hospital response status.
- Ambulance utilization.
- Emergency category trends.
- Alerts and exceptions.
- Recent audit events.

The admin dashboard must not contain patient SOS controls as a primary action.

## 9. Authentication and authorization

### 9.1 Authentication

Use Supabase Auth for real accounts.

The public SOS page must remain accessible without login.

Protected role pages must require:

- A valid access token.
- A valid role claim.
- A record-level permission check.

### 9.2 Authorization rules

The backend must verify every protected request.

Examples:

- Patient can read only their own emergency.
- Driver can update only their assigned emergency.
- Hospital can respond only for its own hospital.
- Admin can access administration APIs.

Frontend route protection is not security. The backend must enforce access.

### 9.3 Logout

Every authenticated dashboard must show a visible logout/sign-out button.

Logout must:

- Revoke or clear the local session.
- Remove stored access/refresh tokens.
- Redirect to the correct login page.
- Prevent back-navigation from showing protected data.

## 10. Realtime data strategy

### 10.1 Supabase Realtime

Use Supabase Realtime for:

- Ambulance location updates.
- Emergency status changes.
- Journey events.
- Hospital responses.
- Admin alerts.

### 10.2 Polling fallback

Polling may be used as a fallback only.

- Polling interval should be 5 seconds for live fleet.
- Polling should not be used for every dashboard at the same time.
- Realtime subscriptions should be preferred for status changes.
- Requests should be canceled or deduplicated when the page changes.

### 10.3 Data freshness

Define status rules:

- Online: last GPS update within 2 minutes.
- Stale: last GPS update older than 2 minutes.
- Offline: no GPS update for a longer configured period.

The UI must show freshness and never claim an offline ambulance is live.

## 11. Data model

Core tables:

- `ambulances`
- `ambulance_telemetry`
- `emergencies`
- `journey_events`
- `hospitals`
- `hospital_responses`
- `profiles`
- `roles`
- `audit_events`
- `notifications`

Important fields:

- Patient ID
- Emergency category
- Emergency coordinates
- Assigned ambulance ID
- Hospital ID
- Status
- Created/dispatched/completed timestamps
- GPS accuracy
- GPS timestamp
- Estimated distance
- Estimated ETA
- Assignment attempt and failure reason

## 12. Analytics and reporting

### 12.1 React operational analytics

The React admin dashboard should show:

- Total emergencies
- Pending emergencies
- Completed emergencies
- Average dispatch time
- Average ambulance response time
- Ambulance utilization
- Available/assigned/offline counts
- Hospital response rate
- Emergency category distribution
- Hourly and daily trends
- Failed assignment count
- Stale GPS count

### 12.2 Supabase reporting views

Create database views for:

- Emergency summary
- Daily emergency trends
- Ambulance utilization
- Average response time
- Hospital allocation
- Driver journey performance

### 12.3 Power BI

Power BI should connect to Supabase reporting views.

Power BI should provide:

- Management KPIs
- Monthly/weekly trends
- Fleet utilization
- Hospital allocation
- Response-time trends
- Operational exception reports

Power BI is a management reporting layer, not the real-time operating dashboard.

## 13. UI and UX requirements

### 13.1 Design system

The UI should use:

- One consistent color system.
- One typography system.
- Reusable spacing, card, button, status, and form components.
- Clear visual hierarchy.
- Responsive desktop/mobile layouts.
- Accessible contrast and focus states.
- Reduced-motion support.

### 13.2 Premium product behavior

The UI should include:

- Smooth page transitions.
- Meaningful micro-interactions.
- Loading skeletons.
- Empty-state illustrations.
- Clear status colors and labels.
- Toast notifications.
- Confirmation dialogs for destructive actions.
- Responsive navigation.
- Mobile-first public SOS screen.

### 13.3 No fake production labels

Production UI must not show:

- Demo
- Sample
- Simulation-only
- Fake
- Not real
- Test-only

The development environment may show a small test-mode indicator.

## 14. Performance and traffic

### 14.1 Frontend

- Use route-based code splitting.
- Lazy-load map and analytics modules.
- Cache stable API responses.
- Deduplicate repeated requests.
- Cancel stale requests.
- Avoid every dashboard polling every API independently.
- Use WebSockets/Realtime for live changes.

### 14.2 Backend

- Use database RPC functions for atomic dispatch.
- Use indexes on status, timestamps, and ambulance ID.
- Use connection pooling.
- Apply rate limits to public SOS.
- Prevent duplicate SOS requests.
- Use request timeouts and retries.
- Log slow database/API operations.

### 14.3 Capacity

The system should be load-tested with:

- 100 concurrent public SOS requests.
- 25 live ambulance devices.
- 1000 dashboard users.
- Multiple simultaneous dispatches.
- MQTT disconnection/reconnection.

## 15. Security

### 15.1 Required controls

- HTTPS only in production.
- Supabase Auth with role claims.
- Backend role and record-level authorization.
- RLS policies in Supabase.
- Service-role key only on the server.
- MQTT TLS and device credentials.
- Rate limiting for public SOS.
- Input validation and coordinate bounds.
- Audit logs for dispatch and status changes.
- Secret rotation plan.
- No credentials in React, Wokwi, GitHub, or exported Node-RED flow.

### 15.2 Privacy

Patient location and emergency information must be protected.

The system should:

- Limit patient data visibility.
- Keep emergency location access role-specific.
- Apply retention rules.
- Avoid exposing patient data in logs.

## 16. Testing plan

### 16.1 Unit tests

- Coordinate validation.
- GPS freshness.
- Nearest-unit selection.
- ETA calculation.
- Journey status transitions.
- Role authorization.
- Duplicate SOS handling.

### 16.2 Integration tests

- Wokwi -> MQTT -> Node-RED -> Flask -> Supabase.
- Real ESP32 -> MQTT -> Node-RED -> Flask -> Supabase.
- Public SOS -> dispatch -> driver.
- Driver status -> patient/admin update.
- Hospital response -> admin update.
- ThingsBoard telemetry.
- Power BI reporting view.

### 16.3 End-to-end tests

Test one complete emergency:

1. Public user presses SOS.
2. Emergency is saved.
3. Nearest ambulance is reserved.
4. Driver receives assignment.
5. Driver accepts.
6. GPS movement updates map.
7. Driver reaches incident.
8. Patient is picked up.
9. Hospital receives patient.
10. Journey completes.
11. Analytics updates.

### 16.4 Failure tests

- No available ambulance.
- GPS offline.
- Stale GPS.
- MQTT disconnect.
- Database timeout.
- Duplicate SOS.
- Two simultaneous emergencies.
- Hospital unavailable.
- Invalid role/token.
- Unauthorized record access.

## 17. Deployment plan

### 17.1 Development

- Local Flask.
- Local React.
- Local Node-RED.
- Wokwi simulator.
- Supabase development project.
- ThingsBoard test tenant.

### 17.2 Production

- React frontend on HTTPS hosting.
- Flask backend on a production WSGI server.
- Supabase production project.
- MQTT broker with TLS.
- ThingsBoard Cloud or private ThingsBoard.
- Power BI workspace.
- Monitoring and error reporting.
- Backups and recovery plan.

## 18. Implementation sequence

The implementation should proceed in the following order:

### Phase 1 — Product flow and UX

- Replace the public login-first flow with one-tap SOS.
- Create public emergency status page.
- Create a consistent design system.
- Add logout/sign-out to all protected dashboards.
- Remove demo wording from production paths.

### Phase 2 — Security and role isolation

- Add role claims.
- Protect every backend API.
- Add record-level authorization.
- Add RLS policies.
- Add patient, driver, hospital, and admin route guards.

### Phase 3 — Dispatch engine

- Implement nearest road-route dispatch.
- Add atomic reservation.
- Add stale GPS rules.
- Add no-ambulance handling.
- Add duplicate SOS handling.

### Phase 4 — Live data

- Connect real ESP32/GPS contract.
- Add MQTT/TLS.
- Add Node-RED integration.
- Add Supabase Realtime.
- Add live fleet and patient tracking.

### Phase 5 — Operational dashboards

- Build patient dashboard.
- Build driver dashboard.
- Build hospital dashboard.
- Build admin dashboard.
- Add live analytics and alerts.

### Phase 6 — Analytics and reporting

- Create reporting views.
- Build React analytics.
- Connect Power BI.
- Add management dashboards.

### Phase 7 — Performance and production readiness

- Add load testing.
- Add monitoring.
- Add backups.
- Add deployment configuration.
- Complete security review.

## 19. Acceptance criteria

The project is ready for the next review only when:

- A public user can request emergency help in one tap without login.
- The public page shows live assignment and status.
- The admin dashboard does not contain patient SOS controls.
- Every protected dashboard has logout.
- Driver can see only assigned jobs.
- Hospital can see only relevant incoming patients.
- Patient can see only their own emergency.
- Backend authorization rejects unauthorized requests.
- The nearest eligible ambulance is reserved atomically.
- No ambulance is falsely assigned.
- Wokwi and real ESP32 use the same payload contract.
- Real GPS movement changes the map.
- Supabase Realtime updates the dashboard.
- ThingsBoard receives telemetry.
- Power BI reads reporting views.
- Analytics calculate real database values.
- UI is responsive and visually consistent.
- Production screens contain no demo wording.
- The system passes the complete emergency test.

## 20. Stop point

No further implementation should begin until this working plan is reviewed.

The next response should be a review of this document, followed by approval or
requested changes to:

- Public SOS flow
- Role isolation
- Dispatch rules
- Hardware architecture
- Realtime strategy
- UI/UX scope
- Analytics scope
- Deployment scope
