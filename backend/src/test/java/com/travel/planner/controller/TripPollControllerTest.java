package com.travel.planner.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.CreatePollRequest;
import com.travel.planner.dto.PollOptionResponse;
import com.travel.planner.dto.TripPollResponse;
import com.travel.planner.dto.VotePollRequest;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtAuthenticationFilter;
import com.travel.planner.security.JwtService;
import com.travel.planner.service.TripPollService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(TripPollController.class)
@AutoConfigureMockMvc(addFilters = false)
class TripPollControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private TripPollService tripPollService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsService userDetailsService;

    @MockBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        User user = User.builder()
                .userId(1L)
                .email("test@travel.com")
                .username("testuser")
                .build();
        CustomUserDetails userDetails = new CustomUserDetails(user);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("1. GET /api/v1/trips/{tripId}/polls -> 200 OK")
    void getPolls_returnsList() throws Exception {
        TripPollResponse poll = TripPollResponse.builder()
                .pollId(20L)
                .tripId(10L)
                .createdById(1L)
                .createdByName("testuser")
                .question("Tối nay ăn gì?")
                .status("OPEN")
                .totalVotes(2)
                .myVotedOptionId(101L)
                .options(List.of(
                        PollOptionResponse.builder()
                                .optionId(101L).optionText("Lẩu").sortOrder(0)
                                .voteCount(2).percentage(100.0).votedByMe(true).voterIds(List.of(1L, 2L))
                                .build()
                ))
                .build();

        when(tripPollService.getPolls(eq(10L), any(User.class))).thenReturn(List.of(poll));

        mockMvc.perform(get("/api/v1/trips/10/polls"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].pollId").value(20))
                .andExpect(jsonPath("$[0].question").value("Tối nay ăn gì?"))
                .andExpect(jsonPath("$[0].totalVotes").value(2))
                .andExpect(jsonPath("$[0].options[0].voteCount").value(2));
    }

    @Test
    @DisplayName("2. POST /api/v1/trips/{tripId}/polls -> 201 Created")
    void createPoll_returnsCreated() throws Exception {
        CreatePollRequest request = CreatePollRequest.builder()
                .question("Đi đâu ngày 2?")
                .options(List.of("Bà Nà Hills", "Cù Lao Chàm"))
                .build();

        TripPollResponse created = TripPollResponse.builder()
                .pollId(20L)
                .tripId(10L)
                .question("Đi đâu ngày 2?")
                .status("OPEN")
                .totalVotes(0)
                .build();

        when(tripPollService.createPoll(eq(10L), any(CreatePollRequest.class), any(User.class)))
                .thenReturn(created);

        mockMvc.perform(post("/api/v1/trips/10/polls")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.pollId").value(20))
                .andExpect(jsonPath("$.status").value("OPEN"));
    }

    @Test
    @DisplayName("3. POST /api/v1/trips/{tripId}/polls với < 2 lựa chọn hoặc câu hỏi rỗng -> 400 Validation Error")
    void createPoll_invalidBody_returnsBadRequest() throws Exception {
        CreatePollRequest invalidOptions = CreatePollRequest.builder()
                .question("Chọn địa điểm?")
                .options(List.of("Chỉ 1 lựa chọn"))
                .build();

        mockMvc.perform(post("/api/v1/trips/10/polls")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidOptions)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Validation Error"));

        CreatePollRequest blankQuestion = CreatePollRequest.builder()
                .question("   ")
                .options(List.of("A", "B"))
                .build();

        mockMvc.perform(post("/api/v1/trips/10/polls")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(blankQuestion)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Validation Error"));
    }

    @Test
    @DisplayName("4. POST /api/v1/trips/{tripId}/polls/{pollId}/vote -> 200 OK; optionId null -> 400")
    void vote_returnsUpdatedAndValidates() throws Exception {
        TripPollResponse updated = TripPollResponse.builder()
                .pollId(20L)
                .tripId(10L)
                .status("OPEN")
                .totalVotes(1)
                .myVotedOptionId(101L)
                .build();

        when(tripPollService.vote(eq(10L), eq(20L), any(VotePollRequest.class), any(User.class)))
                .thenReturn(updated);

        mockMvc.perform(post("/api/v1/trips/10/polls/20/vote")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VotePollRequest(101L))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalVotes").value(1))
                .andExpect(jsonPath("$.myVotedOptionId").value(101));

        mockMvc.perform(post("/api/v1/trips/10/polls/20/vote")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VotePollRequest(null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Validation Error"));
    }

    @Test
    @DisplayName("5. DELETE vote, PATCH close, DELETE poll -> 200 OK")
    void unvoteCloseAndDeletePoll_returnOk() throws Exception {
        TripPollResponse unvoted = TripPollResponse.builder().pollId(20L).totalVotes(0).build();
        when(tripPollService.unvote(eq(10L), eq(20L), any(User.class))).thenReturn(unvoted);

        mockMvc.perform(delete("/api/v1/trips/10/polls/20/vote"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalVotes").value(0));

        TripPollResponse closed = TripPollResponse.builder().pollId(20L).status("CLOSED").build();
        when(tripPollService.closePoll(eq(10L), eq(20L), any(User.class))).thenReturn(closed);

        mockMvc.perform(patch("/api/v1/trips/10/polls/20/close"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));

        doNothing().when(tripPollService).deletePoll(eq(10L), eq(20L), any(User.class));

        mockMvc.perform(delete("/api/v1/trips/10/polls/20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Xóa bình chọn thành công."));
    }
}

