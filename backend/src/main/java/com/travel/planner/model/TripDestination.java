package com.travel.planner.model;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

@Entity
@Table(name = "trip_destinations", schema = "app")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(exclude = {"trip", "destination"})
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class TripDestination implements Persistable<TripDestinationId> {

    @EmbeddedId
    @EqualsAndHashCode.Include
    private TripDestinationId id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("tripId")
    @JoinColumn(name = "trip_id", nullable = false)
    private Trip trip;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("provinceCode")
    @JoinColumn(name = "province_code", referencedColumnName = "province_code", nullable = false)
    private Destination destination;

    @Column(name = "position_index", nullable = false)
    @Builder.Default
    private Integer positionIndex = 0;

    @Transient
    @Builder.Default
    private boolean isNew = true;

    @Override
    public boolean isNew() {
        return isNew;
    }

    @PostLoad
    @PostPersist
    void markNotNew() {
        this.isNew = false;
    }
}
