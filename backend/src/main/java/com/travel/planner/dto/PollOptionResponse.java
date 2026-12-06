package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PollOptionResponse {

    private Long optionId;
    private String optionText;
    private Integer sortOrder;
    private long voteCount;
    private double percentage;
    private boolean votedByMe;
    private List<Long> voterIds;
}
