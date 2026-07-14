# Feature Specification: Real-Time Chat & Video Calling Platform (Discord-style)

**Feature Branch**: `001-realtime-chat-video`

**Created**: 2026-07-14

**Status**: Draft

**Input**: User description: "Build a real-time chat and video calling application modeled on Discord. Users & auth: Users sign up and log in. Each user has a display name and avatar. A user's online/offline status is visible to others. Servers: A logged-in user can create a server (a named community with an optional image). The creator becomes its owner. Users join servers via an invite link the owner can generate. A server lists its members and their online status in a sidebar. Owners can rename the server and remove members. Channels: Every server starts with a default \"general\" text channel. Members can see all channels; the owner can create, rename, and delete text channels and voice channels. Deleting a channel removes its messages. Messaging: Inside a text channel, members send text messages. Messages appear for all members in real time without refreshing. Each message shows author name, avatar, timestamp, and content. Authors can edit and delete their own messages; edits are marked. Messages load newest-first with infinite scroll for history. Typing indicators show when someone is composing. Direct messages: Any user can open a 1-on-1 DM conversation with another member of a shared server. DMs behave like channels (real time, edit, delete). Voice/video calls: A member can join a voice channel, which starts or joins a live call with the other members currently in that channel (support at least 2, target up to 4 participants). Participants can toggle their microphone and camera, see each other's video tiles, see who is speaking/muted, and leave the call. The channel list shows who is currently connected to each voice channel. 1-on-1 video calls can also be started from a DM. Out of scope for v1: message attachments/files, reactions, threads, roles/permissions beyond owner vs member, screen sharing, mobile apps, message search."

## Clarifications

### Session 2026-07-14

- Q: When a server owner attempts to leave the server voluntarily, what should happen, given a server must always have exactly one owner? → A: Owner cannot leave voluntarily; their only way to exit is to delete the entire server.
- Q: When a member connected to a voice/video call is removed from the server mid-call, how quickly must their access be revoked? → A: Immediately force-disconnected from the call at the same moment as server removal.
- Q: What happens to an active voice/video call when its channel is deleted mid-call? → A: The call ends immediately and all participants are disconnected.
- Q: What happens to an existing DM conversation if the two participants later no longer share any server? → A: The DM is unaffected — once opened, a DM persists regardless of shared-server membership.
- Q: When a call participant's network connection drops, how should the system treat them? → A: A short grace period (10 seconds) to reconnect before being treated as departed, to tolerate brief network blips.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Join a Server and Chat in Real Time (Priority: P1)

A new user signs up, creates a server (or joins one via an invite link), and
exchanges text messages with other members in the server's default "general"
channel. Everyone in the channel sees new messages, edits, and deletions
appear instantly, without refreshing the page.

**Why this priority**: This is the core value of the product — real-time
group text chat. Without this, there is no product. It is the smallest
slice that is independently useful and demoable.

**Independent Test**: Two accounts can be created, one creates a server and
shares its invite link, the second joins, and both can send a message and
see the other's message appear on their screen within seconds without
reloading. Delivers value on its own: a working real-time chat room.

**Acceptance Scenarios**:

1. **Given** a logged-out visitor, **When** they sign up with a display name
   and complete authentication, **Then** they land in the app with a profile
   showing their display name and avatar.
2. **Given** a logged-in user, **When** they create a server and give it a
   name, **Then** they become the server's owner, a default "general" text
   channel is created automatically, and they are the only member.
3. **Given** a server owner, **When** they generate an invite link and share
   it, **Then** another logged-in user who opens that link joins the server
   as a member and can see its channels and member list.
4. **Given** two members viewing the same text channel, **When** one sends a
   message, **Then** the other sees the new message appear in their channel
   view within seconds, showing the author's name, avatar, timestamp, and
   content, without refreshing the page.
5. **Given** a member who authored a message, **When** they edit it, **Then**
   the updated content appears for all members with a visible "edited"
   marker; **when** they delete it, **Then** it disappears for all members.
6. **Given** a member scrolling up in a channel with long history, **When**
   they reach the top of the currently loaded messages, **Then** older
   messages load automatically (infinite scroll) in newest-first order.
7. **Given** a member typing in the message box, **When** another member is
   viewing the same channel, **Then** the other member sees a typing
   indicator for as long as typing continues, and it disappears shortly
   after typing stops or a message is sent.
8. **Given** a server's member sidebar, **When** a member's connection state
   changes (comes online or goes offline), **Then** other members viewing
   the sidebar see the updated status without refreshing.
9. **Given** a server owner whose invite link has already been shared,
   **When** they regenerate the invite link, **Then** a new link is issued
   and anyone subsequently opening the previous link can no longer use it
   to join the server.
10. **Given** a member of a server who is not its owner, **When** they
    choose to leave the server, **Then** they immediately lose access to
    its channels and no longer appear in the member sidebar for the
    remaining members.

---

### User Story 2 - Voice and Video Calls in a Server (Priority: P2)

A member joins a voice channel and enters a live audio/video call with
whoever else is already in that channel. Participants can mute/unmute their
microphone, turn their camera on/off, see the video tiles and speaking/muted
state of others, and leave the call at any time.

**Why this priority**: Voice/video calling is the second pillar of the
product, but it depends on servers, channels, and membership already
existing (delivered in User Story 1), and it is a self-contained capability
that can be built, demoed, and validated on its own once that foundation
exists.

**Independent Test**: With a server and a voice channel already in place
(from User Story 1's foundation), two members join the same voice channel
from separate sessions and can see/hear each other, toggle mic/camera, and
observe the other's mute and speaking state — verifiable without any of
User Story 3's DM functionality.

**Acceptance Scenarios**:

1. **Given** a server with a voice channel, **When** a member joins it,
   **Then** they enter a live call with any other members already connected
   to that channel, and the channel list shows them as connected.
2. **Given** two members in the same voice channel call, **When** one
   toggles their camera on, **Then** the other sees that member's video
   tile appear; **when** toggled off, **Then** the tile no longer shows
   video.
3. **Given** a member in a call, **When** they mute their microphone,
   **Then** other participants see a visible muted indicator for that
   member; **when** they speak while unmuted, **Then** other participants
   see a visible speaking indicator for them.
4. **Given** a member in a call, **When** they choose to leave, **Then**
   they are removed from the call and the channel list no longer shows
   them as connected to that voice channel.
5. **Given** a voice channel already hosting 2 participants, **When** a
   third and then a fourth member join, **Then** all participants can see
   and hear one another (up to 4 concurrent participants supported).
6. **Given** a participant in a call whose network connection drops,
   **When** they reconnect within 10 seconds, **Then** they resume the
   call without being shown as having left; **when** they do not reconnect
   within that window, **Then** they are removed from the call and the
   channel's connected-members list.

---

### User Story 3 - Direct Messages Between Members (Priority: P3)

Any user can open a private 1-on-1 conversation with another user they
share at least one server with, exchange real-time text messages with the
same edit/delete behavior as a channel, and optionally start a 1-on-1 video
call directly from that conversation.

**Why this priority**: Valuable but scoped to a single pair of users and
independent of any specific server's channel structure; it builds on the
real-time messaging engine from User Story 1 and the call mechanics from
User Story 2, so it is delivered after both.

**Independent Test**: Two users who share a server (from User Story 1) can
open a DM with each other, send/edit/delete messages in real time exactly
as in a channel, and start a 1-on-1 video call from that DM (reusing User
Story 2's call mechanics) — independently verifiable without needing a
third user or a third-party server.

**Acceptance Scenarios**:

1. **Given** two users who are both members of at least one shared server,
   **When** one opens a DM with the other, **Then** a private 1-on-1
   conversation is created (or the existing one is opened) visible only to
   the two participants.
2. **Given** an open DM conversation, **When** either participant sends a
   message, **Then** it appears for the other participant in real time with
   the same author/timestamp/content display, edit marker, and
   delete behavior as a channel message.
3. **Given** an open DM conversation, **When** a participant starts a video
   call from it, **Then** the other participant is invited into a live
   1-on-1 call with the same mic/camera/leave controls as a voice channel
   call.
4. **Given** two users with an existing DM conversation, **When** they no
   longer share any server (e.g., one leaves or is removed from every
   shared server), **Then** the DM conversation remains fully accessible
   to both participants, unaffected by the change.

---

### User Story 4 - Server and Channel Administration (Priority: P4)

A server owner manages their server's identity and structure: renaming the
server, removing members, and creating, renaming, and deleting text and
voice channels.

**Why this priority**: Administration refines and secures a server that
already works end-to-end for chat and calls (User Stories 1-3); it is not
required to demonstrate the product's core real-time value, so it is
delivered last.

**Independent Test**: Using a server created in User Story 1, the owner can
rename the server, create a new text or voice channel, rename an existing
channel, delete a channel (verifying its messages are gone), and remove a
member — each independently verifiable against the existing server without
needing voice calls or DMs to be functional.

**Acceptance Scenarios**:

1. **Given** a server owner, **When** they rename the server, **Then** all
   members see the updated name.
2. **Given** a server owner, **When** they create a new text or voice
   channel, **Then** it appears in the channel list for all members
   immediately.
3. **Given** a server owner, **When** they rename a channel, **Then** the
   new name is reflected for all members.
4. **Given** a server owner, **When** they delete a channel, **Then** the
   channel and all of its messages are permanently removed for all
   members.
5. **Given** a server owner, **When** they remove a member from the server,
   **Then** that member loses access to the server's channels and no
   longer appears in the member sidebar.
6. **Given** a non-owner member, **When** they attempt to rename/delete a
   channel, rename the server, or remove another member, **Then** the
   action is denied.
7. **Given** a server owner, **When** they attempt to leave the server as
   a regular member would, **Then** the action is denied, since a server
   owner cannot leave their own server voluntarily.
8. **Given** a server owner, **When** they delete the entire server,
   **Then** the server, its channels, and all of their messages are
   permanently removed, and all members immediately lose access.
9. **Given** a member currently connected to one of the server's voice
   channels, **When** the owner removes them from the server, **Then**
   they are immediately force-disconnected from the call and the channel
   list no longer shows them as connected.
10. **Given** a voice channel with an active call, **When** the owner
    deletes that channel, **Then** the call ends immediately and all of
    its participants are disconnected.

---

### Edge Cases

- What happens when a message author edits or deletes a message that
  another member currently has open/visible — is the change reflected
  live for that viewer?
- What happens when a user opens the same account in two places at once —
  is presence shown as online as long as any session is active?

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow a visitor to sign up for a new account and
  subsequently log in and out.
- **FR-002**: System MUST allow each user to set a display name and an
  avatar image, both visible to other users.
- **FR-003**: System MUST track and display each user's online/offline
  status to other users who share a server or DM with them.
- **FR-004**: System MUST allow a logged-in user to create a server with a
  name and an optional image; the creator becomes the server's owner.
- **FR-005**: System MUST automatically create a default text channel named
  "general" whenever a new server is created.
- **FR-006**: System MUST allow a server owner to generate an invite link
  that grants any logged-in user who opens it membership in that server.
- **FR-007**: System MUST allow a server owner to invalidate/regenerate the
  server's invite link, after which the previous link no longer grants
  membership.
- **FR-008**: System MUST display, for each server, a sidebar listing its
  members and each member's current online/offline status.
- **FR-009**: System MUST allow a server owner to rename the server.
- **FR-010**: System MUST allow a server owner to remove a member from the
  server, after which that member no longer has access to the server,
  including immediate forced disconnection from any voice/video call in
  that server they are currently connected to.
- **FR-011**: System MUST allow any non-owner server member to leave a
  server voluntarily; a server owner MUST NOT be able to leave their own
  server and can only relinquish it by deleting the server entirely.
- **FR-012**: System MUST allow all members of a server to view the list of
  its text and voice channels.
- **FR-013**: System MUST allow a server owner to create, rename, and
  delete text channels and voice channels within their server.
- **FR-014**: System MUST permanently remove all messages belonging to a
  channel when that channel is deleted.
- **FR-015**: System MUST allow a member to send a text message in a text
  channel they belong to, and MUST deliver that message to all other
  members currently viewing the channel in real time, without requiring a
  manual refresh.
- **FR-016**: System MUST display, for each message, the author's display
  name and avatar, a timestamp, and the message content.
- **FR-017**: System MUST allow a message's author to edit its content, and
  MUST visibly mark edited messages as edited for all viewers.
- **FR-018**: System MUST allow a message's author to delete it, removing
  it in real time for all members viewing the channel.
- **FR-019**: System MUST load channel message history newest-first and
  MUST support loading progressively older messages as a member scrolls
  back (infinite scroll), without requiring pagination controls.
- **FR-020**: System MUST show other members a typing indicator while a
  member is actively composing a message in a channel or DM, and MUST clear
  it when typing stops or the message is sent.
- **FR-021**: System MUST allow any user to open a 1-on-1 direct message
  conversation with another user with whom they share at least one server
  at the time the conversation is first opened.
- **FR-022**: System MUST apply the same real-time delivery, author/
  timestamp/content display, edit-with-marker, and delete behavior to
  direct messages as to channel messages.
- **FR-023**: System MUST allow a member to join a voice channel, placing
  them into a live call with any other members currently connected to that
  same voice channel.
- **FR-024**: System MUST support at least 2 and up to 4 concurrent
  participants in a single voice/video call.
- **FR-025**: System MUST allow each call participant to independently
  toggle their own microphone and camera on/off.
- **FR-026**: System MUST show each call participant a video tile for
  every other participant whose camera is on, and MUST indicate each
  participant's current muted and speaking state.
- **FR-027**: System MUST allow a participant to leave a call at any time,
  and MUST reflect their departure to remaining participants.
- **FR-028**: System MUST display, in the channel list, which members are
  currently connected to each voice channel.
- **FR-029**: System MUST allow a 1-on-1 video call to be started directly
  from an open direct message conversation, using the same call controls
  and behavior as a voice channel call.
- **FR-030**: System MUST deny channel management, server renaming, and
  member removal actions when attempted by a member who is not the
  server's owner.
- **FR-031**: System MUST allow a server owner to delete the entire
  server, permanently removing the server, its channels, and all of their
  messages, for all members.
- **FR-032**: System MUST immediately end any active voice/video call
  hosted in a voice channel and disconnect all of its participants when
  that channel is deleted.
- **FR-033**: Once a direct message conversation exists between two
  users, System MUST continue to allow both participants full access to
  send messages and view its history, even if they later no longer share
  any server.
- **FR-034**: System MUST allow a call participant whose connection drops
  a grace period of up to 10 seconds to reconnect before treating them as
  having left the call; if they do not reconnect within that window, they
  MUST be removed from the call and the channel's connected-members list.

### Key Entities

- **User**: An individual account holder; has a display name, an avatar,
  credentials for authentication, and an online/offline presence state.
- **Server**: A named community with an optional image and exactly one
  owner (a User); contains channels and members.
- **Server Membership**: The relationship between a User and a Server they
  belong to, including whether that User is the owner.
- **Invite Link**: A shareable link tied to a Server that grants membership
  to whoever redeems it, until it is regenerated/invalidated by the owner.
- **Channel**: A named, ordered space within a Server for either text
  messages or a voice/video call; has a type (text or voice).
- **Message**: A piece of content authored by a User inside a text Channel
  or a Direct Message Conversation; has content, a timestamp, an author, and
  edited/deleted state.
- **Direct Message Conversation**: A private 1-on-1 messaging thread between
  exactly two Users who share at least one Server.
- **Call**: A live voice/video session associated with a voice Channel or a
  Direct Message Conversation, with 2-4 concurrent Participants.
- **Call Participant**: A User's presence within a Call, including their
  current microphone-muted, camera-on/off, and speaking state.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can go from completing sign-up to sending their
  first message in a server in under 2 minutes.
- **SC-002**: A message sent by one member appears on another member's
  screen within 2 seconds, with no manual refresh required.
- **SC-003**: A shared invite link lets a new user join a server and see
  its channels and member list within 30 seconds of opening the link.
- **SC-004**: Members can scroll back through at least 500 historical
  messages in a channel purely by scrolling, with no separate "load more"
  action required.
- **SC-005**: Message edits and deletions are reflected on all other
  viewers' screens within 2 seconds of the change.
- **SC-006**: A user's online/offline status change is visible to other
  users within 5 seconds.
- **SC-007**: At least 95% of attempts to join a voice/video call with up
  to 4 participants succeed in establishing two-way audio and video among
  all participants.
- **SC-008**: Toggling a participant's microphone or camera state, or a
  change in who is speaking, is reflected to other participants within 1
  second.
- **SC-009**: A server owner can remove a member or delete a channel, and
  have that change (including message removal for deleted channels)
  reflected for all remaining members within 2 seconds.
- **SC-010**: A call participant whose connection drops and who
  reconnects within 10 seconds resumes the call seamlessly; if they do
  not reconnect within that window, other participants see them removed
  from the call within 2 seconds of the window elapsing.

## Out of Scope

The following are explicitly excluded from this feature (v1):

- Message attachments or file uploads.
- Message reactions (e.g. emoji reactions).
- Threaded replies within a channel.
- Any roles or permissions beyond the two defined here (owner vs. member).
- Screen sharing during voice/video calls.
- Native mobile applications.
- Message search.

## Assumptions

- Authentication is a standard sign-up/log-in flow (e.g. email + password);
  email verification and password-reset flows are assumed to exist but are
  not detailed further, as this spec focuses on chat/video functionality.
  Session-based access (staying logged in across visits) is assumed.
- An invite link is reusable by multiple people until the owner explicitly
  regenerates it; regenerating immediately invalidates the previous link
  (see User Story 1, acceptance scenario 9). There is no separate
  single-use or expiring-invite concept in v1.
- Joining a new voice channel automatically leaves any voice channel or
  call the member was previously connected to, since a user can only be
  connected to one call at a time.
- There is no cap on the number of servers a user can create or join, and
  no cap on the number of channels within a server, beyond what is needed
  to keep the interface usable.
- Message content is plain text only in v1 (no attachments/files, per the
  explicit out-of-scope list); reasonable message length limits and basic
  input sanitization are assumed but not separately specified.
- Deleting a user's account entirely (account closure/deletion) is out of
  scope for v1; only leaving/being-removed-from individual servers is
  covered.
