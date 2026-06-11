import {
    createChatService,
    createGroupChatService,
    getChatByIdService,
    getChatMembersService,
    getUserChatsService,
    addMemberToChatService,
    removeMemberFromChatService,
    leaveChatService,
    updateChatInfoService,
    deleteChatService,
} from '../services/chat.service.js';

export async function createChat(req, res, next) {
    try {
        const result = await createChatService(req.body, req.user._id);
        res.status(201).send(result);
    } catch (error) {
        next(error);
    }
}

export async function createGroupChat(req, res, next) {
    try {
        const result = await createGroupChatService(req.body, req.user._id);
        res.status(201).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getChatById(req, res, next) {
    try {
        const result = await getChatByIdService(req.params.chatId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getUserChats(req, res, next) {
    try {
        const result = await getUserChatsService(req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function getChatMembers(req, res, next) {
    try {
        const result = await getChatMembersService(req.params.chatId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function addMemberToChat(req, res, next) {
    try {
        const result = await addMemberToChatService(req.params.chatId, req.body.userId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function removeMemberFromChat(req, res, next) {
    try {
        const result = await removeMemberFromChatService(req.params.chatId, req.params.userId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function leaveChat(req, res, next) {
    try {
        const result = await leaveChatService(req.params.chatId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function updateChatInfo(req, res, next) {
    try {
        const result = await updateChatInfoService(req.params.chatId, req.body, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}

export async function deleteChat(req, res, next) {
    try {
        const result = await deleteChatService(req.params.chatId, req.user._id);
        res.status(200).send(result);
    } catch (error) {
        next(error);
    }
}