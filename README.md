
## Architecture and Technical Documentation

### Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Mobile application | React Native, Expo, TypeScript | Cross-platform mobile application |
| Navigation | Expo Router | File-based navigation and screen routing |
| Backend and database | Supabase, PostgreSQL | Persistent data storage and backend services |
| Authentication | Supabase Auth | Email/password authentication and session management |
| Authorization | PostgreSQL Row Level Security (RLS) | Role-based and ownership-based data access |
| Realtime communication | Supabase Realtime | Live message and call-state updates |
| File storage | Supabase Storage | Property image uploads |
| Calling infrastructure | LiveKit token endpoint | Call authorization and token issuance preparation |
| Testing | Jest, TypeScript | Unit, integration and type checks |


### Mobile Application
- **React Native:** Cross-platform mobile application development.
- **Expo:** Application development, bundling and build tooling.
- **TypeScript:** Type-safe application logic and component development.
- **Expo Router:** File-based navigation and route management.
- **React:** Component-based UI architecture.

### Backend and Database
- **Supabase:** Backend-as-a-Service providing authentication, database, storage and realtime capabilities.
- **PostgreSQL:** Relational database for users, properties, conversations, messages and call records.
- **Supabase Auth:** Email/password authentication and session management.
- **PostgreSQL Row Level Security (RLS):** Database-level authorization and access control.
- **Supabase Realtime:** Realtime message and application state updates.
- **Supabase Storage:** Property image storage and retrieval.
- **Supabase Edge Functions:** Server-side functionality, including the LiveKit token endpoint.

### Communication and Calling
- **LiveKit:** Intended infrastructure for in-app audio/video communication and room-based calling.
- **LiveKit Token API:** Backend endpoint for generating call access tokens.


### Maps and Geolocation
- **Geographical Coordinates (Latitude/Longitude):** Property location storage and validation.
- **In-app maps (OpenStreetMap + Leaflet in `react-native-webview`):** Map view of all listings, embedded map on each property, tap-to-pin location selection. No API key needed (CARTO raster tiles).
- **Device location (`expo-location`):** "Use my current location" geotagging when creating/editing a listing.
- **External Maps URL Integration:** "Directions" opens the location in the phone's maps app.


### Testing and Quality Assurance
- **Jest:** Unit and integration testing.
- **TypeScript Compiler:** Static type checking.
- **Supabase Integration Tests:** Validation of backend workflows against a dedicated test project.
- **Manual Testing:** Authentication, marketplace, messaging, authorization and device-level verification.

### Development and Build Tools
- **Node.js:** JavaScript runtime for development tooling.
- **npm:** Dependency and package management.
- **Expo CLI:** Development server and application bundling.
- **EAS Build:** Android application build and packaging, where configured.
- **Git and GitHub:** Version control and source-code management.

### Architecture Summary

| Layer | Technologies |
|---|---|
| Mobile frontend | React Native, React, TypeScript |
| Application framework | Expo |
| Navigation | Expo Router |
| Backend services | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Authorization | PostgreSQL RLS |
| Realtime | Supabase Realtime |
| File storage | Supabase Storage |
| Serverless backend | Supabase Edge Functions |
| Calling infrastructure | LiveKit (partial integration) |
| Geolocation | OpenStreetMap/Leaflet (WebView), expo-location, Latitude/Longitude |
| Testing | Jest, TypeScript |
| Build tooling | Node.js, npm, Expo CLI, EAS Build |
| Version control | Git, GitHub |


### System Architecture

LandConnect follows a feature-oriented React Native architecture with Supabase providing backend services.

The mobile application communicates with Supabase for authentication, database operations, file storage and realtime subscriptions.

**High-level architecture:**

```text
              LandConnect Mobile App
             (React Native + Expo)
                       |
          +------------+------------+
          |            |            |
        Auth       Marketplace   Messaging
          |            |            |
          +------------+------------+
                       |
                 Supabase Client
                       |
          +------------+------------+
          |            |            |
      Supabase      PostgreSQL   Supabase
        Auth          + RLS      Storage
                       |
                 Supabase Realtime

                 Calling Services
                       |
              Call Lifecycle Service
                       |
              LiveKit Token Endpoint
                       |
                 LiveKit Server
```

The calling architecture currently supports call lifecycle management and token issuance. Native LiveKit media integration, room connections and actual audio/video streaming remain incomplete.

### Application Modules

- **Authentication (`src/features/auth`):** Handles registration, login, session persistence, authentication state and user role management.
- **Marketplace (`src/features/marketplace`):** Handles property listings, property details, search, listing creation, editing and image uploads.
- **Messaging (`src/features/messaging`):** Handles conversations, property-linked messaging, message persistence and realtime message subscriptions.
- **Calling (`src/features/calling`):** Handles call initiation, incoming-call notifications, call lifecycle transitions and call-related services.
- **Property Location (`src/features/propertyLocation`):** Coordinate validation, the Leaflet map page builder (`mapHtml.ts`), `PropertyMap` and the `LocationPicker` used in listing forms.
- **Meetings (`src/features/meetings`):** Property meeting rooms — group LiveKit video rooms hosted by the listing owner.

### Database and Backend Design

Supabase PostgreSQL is used as the primary relational database.

The backend supports the following functional areas:

- User authentication and role metadata.
- Buyer, Seller and Broker role management.
- Property listing records and ownership.
- Property image storage.
- Conversations associated with users and properties.
- Persistent messages and conversation history.
- Call records and call lifecycle state.

Database migrations are maintained in `supabase/migrations`.

Row Level Security (RLS) policies enforce access restrictions at the database level rather than relying exclusively on frontend checks.

Storage policies control access to property images.

Realtime subscriptions allow clients to receive message updates without repeatedly fetching the conversation history.

### Authentication and Authorization

Supabase Auth provides email/password authentication and session persistence.

User roles include:

- **Buyer:** Can discover properties, view listing details and communicate with sellers or brokers.
- **Seller:** Can create and manage their own property listings and communicate with interested users.
- **Broker:** Can participate in marketplace interactions and manage listings according to the implemented ownership and authorization rules.

Roles are selected during signup and stored through authentication metadata and the corresponding database migration.

Database RLS policies provide an additional layer of authorization for protected operations.

### Messaging Implementation

Messaging uses persistent conversation and message records in Supabase PostgreSQL.

The implementation supports:

- Creating and retrieving conversations.
- Property-linked conversations.
- Sending and retrieving messages.
- Maintaining conversation history.
- Realtime message subscriptions.

This allows buyers, sellers and brokers to communicate within the application without requiring personal phone-number sharing.

### Audio and Video Calling

The calling module implements the initial call lifecycle:

- Initiating calls.
- Tracking call state.
- Receiving incoming-call notifications.
- Accepting or rejecting calls through lifecycle transitions.
- Ending calls.
- Requesting call authorization tokens through the LiveKit token endpoint.

**Current limitation:** The native LiveKit SDK integration, room connection, microphone and camera streaming, local and remote media rendering, and verified two-device audio/video communication have not yet been implemented.

Call lifecycle functionality must not be considered equivalent to a working audio/video calling system.

### Maps and Geolocation

Property records support geographical coordinates.

Listings are shown on an in-app map (Discover → map icon, or "View on map" on a property). Sellers and brokers pick a listing's location by tapping the map or using their current location; the pin fills the latitude/longitude fields, which are validated before saving. Listings without coordinates still save and show a text fallback.

The map is an OpenStreetMap/Leaflet page rendered in `react-native-webview` (an iframe on web). This avoids a Google Maps API key and billing setup for the prototype; the trade-off is that tiles load over the network and the map is a web view rather than a native map view.

### Meeting Rooms

A meeting room is a group audio/video room for one property:

- **Host:** the listing owner (seller or broker), from "Start meeting room" on their property page.
- **Guests:** only people who already have a conversation with the host about that property (buyers or brokers). The database rejects anyone else (`open_meeting_room` RPC).
- Each guest gets an invite message in their chat and a "Join meeting" banner; open rooms are also listed under Menu → Meeting rooms.
- One open room per property; inviting more people reuses it. Only the host can end it for everyone.
- Media runs on LiveKit; `livekit-token` issues a token only to members of an open room (`meeting_id`).


### Testing Strategy

The project uses Jest for automated tests and TypeScript for static type checking.

Available quality checks:

```bash
npm test
npm run typecheck
```

Automated tests cover selected application workflows using mocked or in-memory service boundaries.



### Development Challenges and Technical Decisions

**1. Role-based access control**

User roles need to remain consistent between signup, application state and database authorization. A database migration applies the signup role metadata with a safe Buyer fallback.

**2. Property-linked messaging**

Conversations are associated with properties to maintain context between buyers, sellers and brokers. Persistent records ensure conversation history remains available across sessions.

**3. Realtime updates**

Supabase Realtime subscriptions are used to receive new messages and call-related updates without requiring continuous manual refreshes.

**4. Secure data access**

RLS policies are used to enforce database-level access restrictions, reducing reliance on frontend-only authorization.

**5. Calling infrastructure**

The initial calling implementation separates call lifecycle management from token generation. LiveKit media integration remains a separate implementation requirement and is documented as an outstanding limitation.

---

## AI-Assisted Development

AI-assisted development tools were used as supporting tools throughout the LandConnect development process. They assisted with architecture planning, implementation, debugging, test planning and technical documentation.

The developer remains responsible for reviewing, understanding and validating the submitted implementation.

### AI Tools Used

| Tool | Usage |
|---|---|
| ChatGPT | Architecture discussions, debugging assistance, implementation guidance, code review and documentation |
| Claude | Development assistance, code analysis, implementation planning and debugging, where used |
| GitHub Copilot / Cursor | Code completion, implementation assistance and refactoring, where used |


### Areas Where AI Assisted

- **Architecture planning:** Discussing application structure, feature separation, backend integration and database design.
- **Implementation support:** Assistance with React Native, TypeScript, Supabase integration and application workflows.
- **Debugging:** Investigating build errors, dependency issues, runtime errors and test failures.
- **Database development:** Reviewing SQL migrations, RLS policies and database relationships.
- **Testing:** Identifying missing test cases, planning integration tests and reviewing test coverage.
- **Documentation:** Preparing setup instructions, architecture descriptions, implementation notes and verification checklists.

