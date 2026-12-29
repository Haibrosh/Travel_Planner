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
public class FriendRequestsOverviewResponse {
    private List<FriendUserDto> incoming;
    private List<FriendUserDto> outgoing;
}
