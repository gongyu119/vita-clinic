package com.vitaclinic.ticket.dto;

import java.util.List;

public class FollowupPageResult {
  private List<FollowupListItem> items;
  private long total;
  private int page;
  private int pageSize;

  public FollowupPageResult(List<FollowupListItem> items, long total, int page, int pageSize) {
    this.items = items;
    this.total = total;
    this.page = page;
    this.pageSize = pageSize;
  }

  public List<FollowupListItem> getItems() {
    return items;
  }

  public long getTotal() {
    return total;
  }

  public int getPage() {
    return page;
  }

  public int getPageSize() {
    return pageSize;
  }

  public int getTotalPages() {
    if (pageSize <= 0) {
      return 0;
    }
    return (int) Math.ceil(total / (double) pageSize);
  }
}
