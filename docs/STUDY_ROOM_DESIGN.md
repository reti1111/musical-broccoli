# Veyra Study Room — implementation design

Status: design prepared; backend implementation is gated on Supabase migration-history recovery.

## Product behavior

Study Room is a shared analysis and teaching space, not a live rated game. The existing main navigation remains unchanged; the entry point belongs inside Study Center.

Initial roles:
- **Owner:** creates the room, controls who may move, changes member roles, revokes access, and closes the room.
- **Editor:** adds legal variations, annotations, arrows/square marks, and notes.
- **Viewer:** follows the board and reads the shared study.

A room can start from the current position, a Study Center opening, a lesson, or an imported PGN. The original lesson and local study remain unchanged; a room receives its own copy.

## Realtime architecture

Use a private channel with a room-specific topic, for example `study-room:<uuid>`.

- **Broadcast:** committed move/variation events, board annotations, note notifications, host-control changes, and snapshot revision notifications.
- **Presence:** participant identity, role, and online/away state only.
- Do not broadcast pointer movement or cursor coordinates. Do not use Presence as a high-frequency event bus.
- Unsubscribe and remove the channel when leaving a room or unmounting the page.
- Private channels must be enforced by Realtime Authorization policies on `realtime.messages`. The project's “Allow public access” setting must be disabled before private-only room channels are relied upon.

Realtime messages are notifications, not the source of truth. The database snapshot and monotonically increasing revision are authoritative.

## Proposed data model

1. `study_rooms`
   - UUID primary key, owner ID, title, visibility, lifecycle status, created/updated timestamps.
   - Private by default; no anonymous public discovery in the first release.

2. `study_room_members`
   - Room ID, user ID, role (`owner | editor | viewer`), membership status, joined timestamp.
   - Unique room/user pair. Revoked memberships remain auditable but cannot read or write room data.

3. `study_room_snapshots`
   - One current snapshot per room: revision, root FEN, canonical mainline PGN, variation tree, annotations, and last editor.
   - Payloads are schema-validated and bounded. The room snapshot is fetched after every reconnect.

4. `study_room_events`
   - Append-only committed events with room ID, revision, event UUID, actor ID, event type, validated payload, and timestamp.
   - Unique `(room_id, revision)` and `(room_id, event_id)` constraints provide ordering and idempotency.

5. `study_room_notes`
   - Room ID, optional variation/node key, author ID, bounded note text, and timestamps.
   - Notes are visible only to active room members.

6. `study_room_invites`
   - Store only a hash of each invite token, its allowed role, expiry, use limit, and revocation state.
   - Never store or log the raw invite token. Joining consumes/validates the token on the server.

The exact schema and indexes will be generated as a migration only after the repository's migration baseline has been recovered and verified.

## Authoritative event flow

1. A client sends an event containing a unique event ID and its `expected_revision`.
2. The server verifies the caller's active membership and role.
3. For a move, the server loads the latest snapshot and validates the move/variation with the same chess rules used by Veyra.
4. The server commits the event and new snapshot atomically only if `expected_revision` still matches.
5. The server increments the revision and broadcasts the committed event.
6. A stale client receives a conflict response and fetches the latest snapshot; it must not overwrite the newer board.
7. Duplicate event IDs return the already-committed result instead of applying the move twice.

The browser never decides authoritative revision numbers, membership, room ownership, or permission checks. No service-role key is exposed to the client.

## Reconnect and consistency

- Subscribe to the private channel, then fetch the authoritative snapshot.
- Ignore duplicate or older broadcasts whose revision is at or below the local revision.
- If a revision gap is detected, fetch the snapshot again rather than guessing missing moves.
- Realtime Replay may help with short event catch-up where supported, but it is bounded and is never the sole recovery mechanism.
- Keep an unsent local draft so a temporary network loss does not erase a learner's work. The draft is not presented as a committed shared move.

## RLS and access control

- Enable RLS on all public study-room tables.
- Only active members can read a room, its snapshot, notes, and events.
- Only owners can invite/revoke members or change roles.
- Editors can submit study edits only through the server-authoritative event path.
- Viewers cannot commit board edits.
- Realtime `SELECT` and `INSERT` policies check both the private topic and active membership.
- Do not add `ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY`: Supabase already enables RLS on this managed table and ownership restrictions can make that statement fail.
- Do not use broad `USING (true)` / `WITH CHECK (true)` policies for private rooms.

## Acceptance tests

1. Two independent browser contexts join the same room and see committed moves in the same revision order.
2. Two simultaneous edits with the same expected revision cannot both overwrite the snapshot.
3. A stale move is rejected and the stale client resynchronizes.
4. Retrying the same event ID does not duplicate a move or note.
5. A disconnected client reconnects and obtains the current snapshot.
6. A revoked member loses access on the next authorized connection; a non-member cannot read or broadcast to the private topic.
7. Viewers cannot commit edits; editors cannot change membership or room ownership.
8. An offline local draft survives refresh and can be deliberately reconciled after reconnect.
9. Study Center lessons, opening studies, and PGNs can be copied into a room without mutating the source material.
10. Board moves, variations, arrows, notes, and host-control changes are covered by integration tests.

## Migration recovery gate

The linked Supabase project has 51 applied migration-ledger records, while the repository has 38 SQL migration files. Eighteen applied migrations have no matching SQL source in the branch, eight name-matched files still have version-prefix mismatches, and five repository migrations have no same-name applied record. The original SQL for the missing foundational migrations is not present in repository history.

A read-only GitHub Actions workflow already exists at `.github/workflows/schema-recovery.yml`. It requires a repository Actions secret named `SUPABASE_DB_URL`, exports the current application schema and the puzzle seed, restores those into an empty PostgreSQL 17 database, and uploads verification evidence. It does not mutate the hosted database.

Do not add or apply the Study Room migration, repair the remote migration ledger, reset the hosted project, or run `db push` until the schema recovery artifact has been reviewed and the clean-install path is understood.
