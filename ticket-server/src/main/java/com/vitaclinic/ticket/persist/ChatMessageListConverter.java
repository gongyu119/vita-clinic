package com.vitaclinic.ticket.persist;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vitaclinic.ticket.model.ChatMessage;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.ArrayList;
import java.util.List;

@Converter
public class ChatMessageListConverter implements AttributeConverter<List<ChatMessage>, String> {

  private static final ObjectMapper MAPPER = new ObjectMapper();

  @Override
  public String convertToDatabaseColumn(List<ChatMessage> attribute) {
    try {
      return MAPPER.writeValueAsString(attribute == null ? List.of() : attribute);
    } catch (Exception ex) {
      throw new IllegalStateException("序列化对话失败", ex);
    }
  }

  @Override
  public List<ChatMessage> convertToEntityAttribute(String dbData) {
    if (dbData == null || dbData.isBlank()) {
      return new ArrayList<>();
    }
    try {
      return MAPPER.readValue(dbData, new TypeReference<>() {});
    } catch (Exception ex) {
      throw new IllegalStateException("反序列化对话失败", ex);
    }
  }
}
