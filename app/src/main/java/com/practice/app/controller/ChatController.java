package com.practice.app.controller;

import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.practice.app.model.Message;

@Controller
public class ChatController {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(ChatController.class);

    @MessageMapping("/chat")
    @SendTo("/topic/channel1")
    public Message handleMessage(@Payload String raw) {
        try {
            log.info("🔴 RAW PAYLOAD length: {}", raw.length());
            log.info("🔴 RAW PAYLOAD preview: {}", raw.substring(0, Math.min(raw.length(), 200)));

            ObjectMapper mapper = new ObjectMapper();
            Message msg = mapper.readValue(raw, Message.class);
            log.info("✅ Images: {}", msg.getImages() != null ? msg.getImages().size() : 0);
            return msg;

        } catch (Exception e) {
            log.error("❌ CRASH: {}", e.getMessage(), e); // ← full stack trace
            return null;
        }
    }
}
