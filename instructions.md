# ApproveIt — Complete Codebase Guide, Architecture, Flow Diagrams & Verification

This document explains the complete **ApproveIt** codebase, exact file locations, system architecture, business logic, function-level flow diagrams, and step-by-step instructions to verify every feature (including Delegation, Same-Role Delegation, Auto-Escalation, Admin Restrictions, Concurrency, and Dark Mode).

---

## 1. High-Level Architecture & Data Flow

ApproveIt follows a strict layered architecture on both frontend and backend:

- **Frontend (`client/src`)**: Atomic Design (`atoms` → `molecules` → `organisms` → `pages`) + Redux Toolkit (`authSlice`, `uiSlice`) + RTK Query (`baseApi` + feature APIs). No component calls `fetch` or `axios` directly.
- **Backend (`server/src`)**: `Routes` → `Middleware` (Auth, Role, Zod Validation) → `Controllers` → `Services` (all business & approval logic) → `Models` (Mongoose / MongoDB).
- **Background Scheduler**: Runs inside the Node process (`escalation.service.js`) on startup and every 30 seconds to escalate timed-out workflow steps.

```mermaid
flowchart LR
  subgraph Client["React 19 + TypeScript Client (client/src)"]
    UI["Pages / Organisms / Molecules / Atoms"]
    Hooks["Hooks (useAuth, useDebounce, useFilters, usePagination)"]
    Store["Redux Store (authSlice, uiSlice)"]
    RTKQ["RTK Query (baseApi + feature APIs)"]
    Token["tokenHelper.ts (sessionStorage)"]
  end

  subgraph Server["Node.js + Express Server (server/src)"]
    Routes["Routes (auth, requests, workflows, users, delegations, audit, dashboard, notifications)"]
    MW["Middleware (authenticate, authorize, validate, errorHandler)"]
    Ctrl["Controllers"]
    Svc["Services (lifecycle, request, workflow, delegation, escalation, user, auth)"]
    Models["Mongoose Models"]
    Sched["Escalation Scheduler (30s interval + startup)"]
  end

  DB[("MongoDB 8.x")]

  UI --> Hooks --> Store
  UI --> RTKQ
  RTKQ -- "getToken()" --> Token
  RTKQ -- "HTTP JSON + Bearer JWT" --> Routes
  Routes --> MW --> Ctrl --> Svc --> Models --> DB
  Sched --> Svc
```

---

## 2. Complete Code Locations

### Backend (`React_Node_Assignment/server/src/`)
| Layer | File | Responsibility |
| :--- | :--- | :--- |
| **Entry & App** | `server.js` | Connects MongoDB, calls `startEscalationScheduler()`, starts Express server |
| | `app.js` | Configures CORS, JSON parser, `/api-docs` (Swagger), `/api/*` routes, `errorHandler` |
| **Config** | `config/env.js`, `config/db.js`, `config/swagger.js` | Environment variables, Mongoose connection, Swagger UI setup |
| **Middleware** | `middleware/auth.middleware.js` | `authenticate` (verifies JWT), `authorize(...roles)` (enforces RBAC with 403) |
| | `middleware/validate.middleware.js` | Validates `req.body` against Zod schemas |
| | `middleware/error.middleware.js` | Maps `ApiError`, Mongoose, and unexpected errors to `{ error: { code, message, fields } }` |
| **Models** | `models/user.model.js` | User schema (`name`, `email`, `passwordHash`, `role`, `managerId`, `leaveBalance`, `isActive`) |
| | `models/workflow.model.js` | Workflow rules per `requestType` (`Leave`, `Work From Home`, `Expense Claim`) |
| | `models/request.model.js` | Requests with `version` (optimistic locking), `steps[]`, `currentStepIndex`, `stepStartedAt` |
| | `models/delegation.model.js` | Active/revoked delegations (`delegatorId`, `delegateId`, `startDate`, `endDate`, `isActive`) |
| | `models/auditEntry.model.js` | Immutable audit log (`requestId`, `actorId`, `onBehalfOfId`, `action`, `comment`, `stepOrder`) |
| | `models/notification.model.js` | In-app notifications (`userId`, `message`, `isRead`, `requestId`) |
| | `models/managerChangeRequest.model.js` | Employee requests to change reporting manager |
| **Services** | `services/auth.service.js` | `register`, `login`, `getMe`, `mapUser` (bcrypt hashing, JWT signing) |
| | `services/workflow.service.js` | `listWorkflows`, `upsertWorkflow`, `evaluateWorkflowForRequest` |
| | `services/request.service.js` | `createRequest`, `listMyRequests`, `getRequestById`, `getInboxRequests`, `getLeaveBalanceSummary` |
| | `services/lifecycle.service.js` | `resolveApproverAuthority`, `atomicUpdateRequest`, `approveRequest`, `rejectRequest`, `sendBackRequest`, `resubmitRequest`, `withdrawRequest`, `cancelRequest` |
| | `services/delegation.service.js` | `createDelegation`, `listMyDelegations`, `revokeDelegation`, `getActiveDelegatorIds`, `isActiveDelegateFor` |
| | `services/escalation.service.js` | `processEscalations`, `findEscalationTarget`, `startEscalationScheduler` |
| | `services/user.service.js` | `listUsers`, `updateUser`, `listManagers`, `listDelegateCandidates` |
| | `services/managerRequest.service.js` | `createManagerRequest`, `listManagerRequests`, `decideManagerRequest` |
| | `services/dashboard.service.js`, `audit.service.js`, `notification.service.js`, `health.service.js` | Role-aware dashboard metrics, audit explorer, notification bell, DB health |
| **Utils** | `utils/password.js`, `utils/validation.js`, `utils/ApiError.js`, `utils/response.js`, `utils/seed.js` | `bcryptjs` helpers, Zod schemas, standard pagination/error responses, DB seed script |

### Frontend (`React_Node_Assignment/client/src/`)
| Layer | File | Responsibility |
| :--- | :--- | :--- |
| **Routing & Shell** | `App.tsx` | Lazy-loaded routes wrapped in `ProtectedRoute` and `RoleRoute` |
| | `components/organisms/AppShell.tsx`, `NavBar.tsx` | Top bar, role-based links, Dark Mode toggle, toast container, notification bell |
| | `components/organisms/ProtectedRoute.tsx`, `RoleRoute.tsx` | Auth & role guards (wait for session restoration before redirecting) |
| **API & State** | `services/baseApi.ts` | Centralized RTK Query `fetchBaseQuery` attaching JWT via `getToken()`, handling `401` logout/toast |
| | `utils/tokenHelper.ts` | `getToken()`, `setToken()`, `clearToken()` backed by `sessionStorage` |
| | `features/auth/authSlice.ts`, `authApi.ts` | User state, login/register mutations, `/auth/me` session restoration |
| | `features/*/*Api.ts` | Co-located RTK Query endpoints with cache invalidation tags |
| **Pages** | `pages/DashboardPage.tsx` | Role-tailored KPI cards, quick actions, recent requests (hides `+ New request` for Admin) |
| | `pages/RequestsPage.tsx` | Employee/Manager/HR request creation + paginated list (`Admin` blocked via `RoleRoute`) |
| | `pages/InboxPage.tsx` | Pending items awaiting action (direct + delegated) |
| | `pages/RequestDetailPage.tsx` | Full details, workflow stepper, `RoleAwareActionBar`, `ConflictNotice`, `AuditTimeline` |
| | `pages/DelegationsPage.tsx` | Create/view/revoke delegations (Manager & HR only; same-role candidates) |
| | `pages/WorkflowsPage.tsx` | Admin workflow builder (steps, approver type, conditions, timeout in minutes) |
| | `pages/UsersPage.tsx` | Admin user management (role, manager, leave balance) + manager-change approvals |
| | `pages/AuditExplorerPage.tsx` | HR/Admin org-wide request & audit log explorer |
| **Styling** | `index.css` | Design Document v1.1 light & `[data-theme='dark']` CSS custom properties, responsive breakpoints |

---

## 3. Core Business Logic & Flow Diagrams

### 3.1 Authentication, Session Persistence & Role Guard
- **Files**: `server/src/services/auth.service.js`, `server/src/middleware/auth.middleware.js`, `client/src/utils/tokenHelper.ts`, `client/src/services/baseApi.ts`, `client/src/App.tsx`
- Registration always forces `role: 'Employee'` and `managerId: null` (ignoring any client-supplied values) and hashes passwords with `bcryptjs` (`10` salt rounds).
- On page refresh, `App.tsx` checks `getToken()` (`sessionStorage`) and calls `GET /api/auth/me` to rehydrate Redux `auth.user`. `ProtectedRoute` and `RoleRoute` wait while `isRestoring` is true so refreshing never flashes or kicks the user to `/login`.

```mermaid
flowchart TD
  Load["App Loads / Page Refresh"] --> HasTok{"getToken() in sessionStorage?"}
  HasTok -- "No" --> Unauth["auth.user = null"]
  HasTok -- "Yes" --> CallMe["GET /api/auth/me (Bearer JWT)"]
  CallMe -- "200 OK" --> SetUser["Redux auth.user restored"]
  CallMe -- "401 Unauthorized" --> Clear["clearToken() + dispatch(logout()) + Toast"]
  SetUser --> Guard{"Route allowed for user.role?"}
  Guard -- "Yes" --> Render["Render Page"]
  Guard -- "No (e.g. Admin on /requests or Employee on /users)" --> UnauthPage["Redirect to /unauthorized"]
```

---

### 3.2 Request Creation & Dynamic Workflow Evaluation
- **Files**: `server/src/services/request.service.js` (`createRequest`), `server/src/services/workflow.service.js` (`evaluateWorkflowForRequest`), `server/src/routes/request.routes.js` (`authorize('Employee', 'Manager', 'HR')`)
- **Admin Restriction**: `POST /api/requests` rejects `Admin` with `403 FORBIDDEN`. On the client, `/requests` is guarded by `<RoleRoute allowedRoles={['Employee', 'Manager', 'HR']}>`, and `NavBar` + `DashboardPage` hide request creation links for `Admin`.
- When a request is raised, `evaluateWorkflowForRequest` loads the MongoDB `Workflow` for that `requestType` and evaluates each step's optional `condition` (e.g. `days > 3` or `amount > 5000`).

```mermaid
flowchart TD
  Start["POST /api/requests (Employee / Manager / HR)"] --> CheckMgr{"Has reportingManager?"}
  CheckMgr -- "No (and workflow needs ReportingManager)" --> ErrMgr["400: NO_REPORTING_MANAGER"]
  CheckMgr -- "Yes" --> Overlap{"Leave/WFH dates overlap existing Pending/Approved?"}
  Overlap -- "Yes" --> ErrOverlap["400: OVERLAPPING_DATES"]
  Overlap -- "No" --> Bal{"Leave days > available balance?"}
  Bal -- "Yes" --> ErrBal["400: INSUFFICIENT_BALANCE"]
  Bal -- "No" --> EvalWF["evaluateWorkflowForRequest(type, data)"]
  EvalWF --> SaveReq["Save Request (status='Pending', currentStepIndex=0, version=0)"]
  SaveReq --> Audit["Create AuditEntry ('Raised') + Notify Step 1 Approver"]
```

---

### 3.3 Approval Lifecycle, Concurrency & Leave Balance
- **Files**: `server/src/services/lifecycle.service.js` (`approveRequest`, `rejectRequest`, `sendBackRequest`, `resubmitRequest`, `withdrawRequest`, `cancelRequest`, `atomicUpdateRequest`)
- **Optimistic Concurrency Control**: Every `Request` has a `version` integer. `atomicUpdateRequest` runs `Request.findOneAndUpdate({ _id, version: expectedVersion }, { $set: ..., $inc: { version: 1 } })`. If two approvers act simultaneously, the second receives `409 CONFLICT` and the UI displays `ConflictNotice` and refreshes.
- **Leave Balance**: Deducted only on final `Approved` transition; restored only when an `Approved` Leave is `Cancelled` before `startDate`.

```mermaid
stateDiagram-v2
  [*] --> Pending: Raise Request
  Pending --> Pending: Approve (more steps remain) / Escalate
  Pending --> Approved: Approve (final step -> deduct Leave balance)
  Pending --> Rejected: Reject (comment required)
  Pending --> SentBack: Send Back (comment required)
  Pending --> Withdrawn: Withdraw (owner)
  SentBack --> Pending: Edit & Resubmit (restarts at Step 0)
  SentBack --> Withdrawn: Withdraw (owner)
  Approved --> Cancelled: Cancel Leave before startDate (restore balance)
```

---

### 3.4 Delegation & Same-Role Enforcement
- **Files**: `server/src/services/delegation.service.js`, `server/src/services/user.service.js` (`listDelegateCandidates`), `server/src/services/lifecycle.service.js` (`resolveApproverAuthority`), `server/src/services/request.service.js` (`getInboxRequests`)
- **Same-Role Rule**:
  - `GET /api/users/delegates` passes `req.user.role` to `listDelegateCandidates(excludeUserId, userRole)` so Managers only see active `Manager` users and HR only see active `HR` users.
  - `POST /api/delegations` (`createDelegation`) verifies `target.role === delegator.role` on the server and throws `400 INVALID_DELEGATE_ROLE` if they differ.
  - Also blocks self-delegation (`SELF_DELEGATION`) and circular delegation (`CIRCULAR_DELEGATION` when `delegateId` currently delegates back to `delegatorId`).
- **Acting on Behalf**: When a delegate views `/inbox`, `getInboxRequests` includes requests assigned to `getActiveDelegatorIds(userId)`. When they approve/reject/send back, `resolveApproverAuthority` returns `{ permitted: true, onBehalfOfId: step.approverId }` and records `onBehalfOfId` in the `AuditEntry`.

```mermaid
flowchart TD
  Create["POST /api/delegations (Manager or HR)"] --> Self{"delegateId == delegatorId?"}
  Self -- "Yes" --> ErrSelf["400 SELF_DELEGATION"]
  Self -- "No" --> SameRole{"target.role == delegator.role?"}
  SameRole -- "No" --> ErrRole["400 INVALID_DELEGATE_ROLE"]
  SameRole -- "Yes" --> Circular{"Active reverse delegation exists?"}
  Circular -- "Yes" --> ErrCirc["400 CIRCULAR_DELEGATION"]
  Circular -- "No" --> SaveDel["Save Delegation (isActive: true)"]

  Act["Delegate acts on Request in Inbox"] --> AuthCheck["resolveApproverAuthority()"]
  AuthCheck --> IsDel["isActiveDelegateFor(actorId, step.approverId)"]
  IsDel -- "True" --> LogAudit["Record AuditEntry with actorId + onBehalfOfId"]
```

---

### 3.5 Auto-Escalation Scheduler
- **Files**: `server/src/services/escalation.service.js` (`startEscalationScheduler`, `processEscalations`, `findEscalationTarget`), `server/src/server.js`
- `startEscalationScheduler(intervalMs = 30000)` runs `processEscalations()` **immediately on startup** and then every 30 seconds.
- For every `Pending` request whose current step has `escalated: false` and `now - stepStartedAt >= escalationTimeoutMinutes * 60000`:
  1. `findEscalationTarget` finds the current approver's `managerId` (or an active `HR` user if the approver has no manager).
  2. Updates `steps[idx].escalated = true`, `steps[idx].approverId = target._id`, `stepStartedAt = now`, and increments `version` atomically.
  3. Writes an `AuditEntry` (`action: 'Escalated'`) and notifies both the new approver and the request owner.

```mermaid
flowchart TD
  Timer["Startup + Every 30s (startEscalationScheduler)"] --> Query["Find Pending Requests"]
  Query --> StepCheck{"step.escalated == false AND elapsed >= timeoutMinutes?"}
  StepCheck -- "No" --> Skip["Skip"]
  StepCheck -- "Yes" --> Target["findEscalationTarget(): approver.managerId or active HR"]
  Target -- "Found" --> Atomic["Atomic update: escalated=true, new approverId, reset stepStartedAt, version+1"]
  Atomic --> Notify["Create AuditEntry ('Escalated') + Notifications"]
```

---

## 4. How to Verify Everything Works

### A. Automated Tests & Coverage (`>= 75%` required)
```bash
# Backend tests + coverage
cd React_Node_Assignment/server
npm run test:coverage

# Frontend tests + coverage + production build
cd ../client
npm run test:coverage
npm run build
```

### B. Manual Feature Verification (in the Running App)
1. **Delegation & Same-Role Enforcement**:
   - Log in as a **Manager** → open **Delegations** (`/delegations`).
   - Open the Delegate dropdown: verify **only other active Managers** appear (no Employees, HR, or Admins).
   - Log in as **HR** → open **Delegations**: verify **only other active HR users** appear.
   - Create an active delegation from Manager A to Manager B covering today's date.
   - Have an Employee reporting to Manager A raise a request → log in as **Manager B** → open **Inbox** (`/inbox`) → verify Manager A's request appears → approve it → open the request's **Audit Timeline** and confirm it logs **"on behalf of Manager A"**.
2. **Auto-Escalation**:
   - Log in as **Admin** → **Workflows** (`/workflows`) → set Step 1 timeout for a request type (e.g., `Work From Home`) to `1` minute and save.
   - Log in as an **Employee** → raise a `Work From Home` request.
   - Wait ~60–90 seconds (scheduler checks on startup and every 30s).
   - Refresh the Request Detail page → verify the Audit Timeline shows an **`Escalated`** entry and the current approver moved to the Manager's manager (or HR).
3. **Admin Cannot Raise Requests**:
   - Log in as **Admin** → verify `My Requests` is **not** in the top NavBar, and `+ New request` / `My Requests` card are **not** on the Dashboard.
   - Manually visit `/requests` in the browser address bar → verify you are redirected to `/unauthorized`.
   - Test `POST /api/requests` with an Admin JWT → verify `403 FORBIDDEN`.
4. **Design Tokens & Dark Mode**:
   - Click the **🌙 / ☀️** toggle button in the top-right `NavBar`.
   - Verify the entire UI switches cleanly to the dark palette (`[data-theme='dark']` on `<html>`), status pills show coloured status dots, and refreshing the page preserves your chosen theme (`localStorage.getItem('approveit_theme')`).
