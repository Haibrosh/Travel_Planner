package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TripPollResponse {

    private Long pollId;
    private Long tripId;
    private Long createdById;
    private String createdByName;
    private String question;
    private String status;
    private LocalDateTime closesAt;
    private long totalVotes;
    private Long myVotedOptionId;
    private List<PollOptionResponse> options;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
