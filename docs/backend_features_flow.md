Messages : 
Sender sends → grey single tick (sent, stored in DB)
     ↓
Recipient's app connects / receives message → 
  socket emits "message_delivered" → backend records delivery → 
  emits "message_status_update" { status: "delivered" } back to sender → 
  sender UI shows grey double tick
     ↓
Recipient opens chat → POST /messages/chat/:chatId/read-all → 
  backend emits "messages_read_bulk" to each sender → 
  sender UI shows blue double tick

Presence : 
1. App opens → socket connects → user goes online → all presence-room subscribers get user_status event

2. App is open (no messages) → frontend sends POST /presence/me/activity periodically as heartbeat
   → updates lastSeen in DB → broadcasts updated status to presence room

3. App closes / network drops → socket disconnects → user goes offline → lastSeen recorded
   → all presence-room subscribers get user_status event
