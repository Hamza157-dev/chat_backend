1- All the users that are in the same group should get a notification with the sender name + message

2-  Real Senior Touch:
Add validation middleware layer:
router.post('/', auth, validate(createChatSchema), createChat);
Recruiters LOVE seeing validation separated.


3- Implementing access.service.js