package com.practice.app.model;

import java.time.LocalDateTime;
import java.util.List;

public class Message {

    private String content;
    private String sender;
    private String type;
    private List<String> images;

    public Message(){
        
    }
    
    public String getType() {
        return type;
    }
    public void setType(String type) {
        this.type = type;
    }
    public List<String> getImages() {
        return images;
    }
    public void setImages(List<String> images) {
        this.images = images;
    }
    public Message(String content, String sender, String type, List<String> images) {
        this.content = content;
        this.sender = sender;
        this.type = type;
        this.images = images;
    }
    public String getContent() {
        return content;
    }
    public void setContent(String content) {
        this.content = content;
    }
    public String getSender() {
        return sender;
    }
    public void setSender(String sender) {
        this.sender = sender;
    }

    


    
}
