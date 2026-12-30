package com.travel.planner.repository;

import com.travel.planner.model.Place;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface PlaceRepository extends JpaRepository<Place, Long> {

    @Query(value = """
            SELECT
                p.place_id AS "placeId",
                p.source,
                p.source_id AS "sourceId",
                p.name,
                p.category,
                p.subcategory,
                p.address,
                p.phone,
                p.website,
                p.opening_hours AS "openingHours",
                p.latitude,
                p.longitude,
                p.province_code AS "provinceCode",
                d.name AS "provinceName",
                d.slug AS "provinceSlug",
                p.rating,
                p.review_count AS "reviewCount",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_url ELSE NULL END AS "photoUrl",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_source ELSE NULL END AS "photoSource",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_attribution ELSE NULL END AS "photoAttribution",
                r.ranking_score AS "rankingScore",
                (c.place_id IS NOT NULL) AS "hasContent",
                c.language AS "contentLanguage"
            FROM analytics.places_v2 p
            LEFT JOIN analytics.destinations_v2 d ON p.province_code = d.province_code
            LEFT JOIN analytics.place_rankings r ON r.place_id = p.place_id
            LEFT JOIN analytics.place_contents c ON c.place_id = p.place_id
            WHERE (CAST(:keyword AS text) IS NULL OR (
                p.name % CAST(:keyword AS text)
                OR p.name ILIKE CONCAT('%', CAST(:keyword AS text), '%')
                OR (p.address IS NOT NULL AND p.address ILIKE CONCAT('%', CAST(:keyword AS text), '%'))
            ))
            AND (CAST(:destinationId AS text) IS NULL OR p.province_code = CAST(:destinationId AS text) OR d.slug = CAST(:destinationId AS text))
            AND (CAST(:category AS text) IS NULL OR p.category = CAST(:category AS text))
            AND (:hasExcludeIds = false OR p.place_id NOT IN (:excludeIds))
            ORDER BY
                CASE WHEN CAST(:sort AS text) = 'name_asc' THEN p.name END ASC,
                CASE WHEN CAST(:sort AS text) = 'name_desc' THEN p.name END DESC,
                CASE WHEN CAST(:sort AS text) = 'rating_asc' THEN p.rating END ASC NULLS LAST,
                CASE WHEN CAST(:sort AS text) = 'rating_desc' THEN p.rating END DESC NULLS LAST,
                CASE WHEN CAST(:sort AS text) = 'rating_desc' THEN p.review_count END DESC NULLS LAST,
                CASE
                    WHEN CAST(:keyword AS text) IS NOT NULL AND p.name ILIKE CONCAT(CAST(:keyword AS text), '%') THEN 0
                    WHEN CAST(:keyword AS text) IS NOT NULL AND p.name ILIKE CONCAT('%', CAST(:keyword AS text), '%') THEN 1
                    WHEN CAST(:keyword AS text) IS NOT NULL AND p.address IS NOT NULL AND p.address ILIKE CONCAT('%', CAST(:keyword AS text), '%') THEN 2
                    ELSE 3
                END ASC,
                CASE
                    WHEN :hasNear = true AND CAST(:sort AS text) = 'ranking_desc' THEN
                        CASE
                            WHEN SQRT(
                                POWER((p.latitude - :nearLat) * 111.32, 2)
                                + POWER((p.longitude - :nearLon) * 111.32 * COS(RADIANS(:nearLat)), 2)
                            ) <= (:radiusMeters / 1000.0) THEN 0
                            WHEN SQRT(
                                POWER((p.latitude - :nearLat) * 111.32, 2)
                                + POWER((p.longitude - :nearLon) * 111.32 * COS(RADIANS(:nearLat)), 2)
                            ) <= GREATEST(35.0, (:radiusMeters / 1000.0) * 2.0) THEN 1
                            ELSE 2
                        END
                    ELSE 0
                END ASC,
                CASE
                    WHEN :hasNear = true AND CAST(:sort AS text) = 'ranking_desc' THEN (
                        0.65 * COALESCE(r.ranking_score, 0)::double precision
                        + 0.35 * (1.0 / (1.0 + (
                            SQRT(
                                POWER((p.latitude - :nearLat) * 111.32, 2)
                                + POWER((p.longitude - :nearLon) * 111.32 * COS(RADIANS(:nearLat)), 2)
                            ) / 8.0
                        )))
                    )
                    ELSE COALESCE(r.ranking_score, 0)::double precision
                END DESC,
                COALESCE(p.review_count, 0) DESC,
                p.place_id ASC
            """,
            countQuery = """
            SELECT COUNT(p.place_id)
            FROM analytics.places_v2 p
            LEFT JOIN analytics.destinations_v2 d ON p.province_code = d.province_code
            WHERE (CAST(:keyword AS text) IS NULL OR (
                p.name % CAST(:keyword AS text)
                OR p.name ILIKE CONCAT('%', CAST(:keyword AS text), '%')
                OR (p.address IS NOT NULL AND p.address ILIKE CONCAT('%', CAST(:keyword AS text), '%'))
            ))
            AND (CAST(:destinationId AS text) IS NULL OR p.province_code = CAST(:destinationId AS text) OR d.slug = CAST(:destinationId AS text))
            AND (CAST(:category AS text) IS NULL OR p.category = CAST(:category AS text))
            AND (:hasExcludeIds = false OR p.place_id NOT IN (:excludeIds))
            AND (:hasNear = false OR (:nearLat IS NOT NULL AND :nearLon IS NOT NULL AND :radiusMeters > 0))
            """,
            nativeQuery = true)
    Page<PlaceProjection> searchPlaces(
            @Param("keyword") String keyword,
            @Param("destinationId") String destinationId,
            @Param("category") String category,
            @Param("sort") String sort,
            @Param("safePhotoOnly") boolean safePhotoOnly,
            @Param("hasNear") boolean hasNear,
            @Param("nearLat") double nearLat,
            @Param("nearLon") double nearLon,
            @Param("radiusMeters") int radiusMeters,
            @Param("hasExcludeIds") boolean hasExcludeIds,
            @Param("excludeIds") Collection<Long> excludeIds,
            Pageable pageable
    );

    @Query(value = """
            SELECT
                p.place_id AS "placeId",
                p.source,
                p.source_id AS "sourceId",
                p.name,
                p.category,
                p.subcategory,
                p.address,
                p.phone,
                p.website,
                p.opening_hours AS "openingHours",
                p.latitude,
                p.longitude,
                p.province_code AS "provinceCode",
                d.name AS "provinceName",
                d.slug AS "provinceSlug",
                p.rating,
                p.review_count AS "reviewCount",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_url ELSE NULL END AS "photoUrl",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_source ELSE NULL END AS "photoSource",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_attribution ELSE NULL END AS "photoAttribution",
                r.ranking_score AS "rankingScore",
                r.subcat_part AS "subcatPart",
                r.wiki_part AS "wikiPart",
                r.rating_part AS "ratingPart",
                r.review_part AS "reviewPart",
                r.formula_version AS "formulaVersion",
                (c.place_id IS NOT NULL) AS "hasContent",
                c.language AS "contentLanguage",
                c.content_source AS "contentSource",
                c.wikidata_id AS "wikidataId",
                c.source_title AS "sourceTitle",
                c.source_wiki_url AS "sourceWikiUrl",
                c.revision_id AS "revisionId",
                c.summary AS "contentSummary",
                c.description_md AS "contentDescriptionMd",
                c.license AS "contentLicense",
                c.attribution AS "contentAttribution",
                c.updated_at AS "contentUpdatedAt"
            FROM analytics.places_v2 p
            LEFT JOIN analytics.destinations_v2 d ON d.province_code = p.province_code
            LEFT JOIN analytics.place_rankings r ON r.place_id = p.place_id
            LEFT JOIN analytics.place_contents c ON c.place_id = p.place_id
            WHERE p.place_id = :placeId
            """, nativeQuery = true)
    Optional<PlaceProjection> findPlaceDetailById(
            @Param("placeId") Long placeId,
            @Param("safePhotoOnly") boolean safePhotoOnly
    );

    @Query(value = """
            SELECT
                p.place_id AS "placeId",
                p.source,
                p.source_id AS "sourceId",
                p.name,
                p.category,
                p.subcategory,
                p.address,
                p.phone,
                p.website,
                p.opening_hours AS "openingHours",
                p.latitude,
                p.longitude,
                p.province_code AS "provinceCode",
                d.name AS "provinceName",
                d.slug AS "provinceSlug",
                p.rating,
                p.review_count AS "reviewCount",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_url ELSE NULL END AS "photoUrl",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_source ELSE NULL END AS "photoSource",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_attribution ELSE NULL END AS "photoAttribution",
                r.ranking_score AS "rankingScore",
                (c.place_id IS NOT NULL) AS "hasContent",
                c.language AS "contentLanguage"
            FROM analytics.places_v2 p
            INNER JOIN analytics.destinations_v2 d ON d.province_code = p.province_code
            INNER JOIN analytics.place_rankings r ON r.place_id = p.place_id
            LEFT JOIN analytics.place_contents c ON c.place_id = p.place_id
            WHERE (d.slug = :provinceSlugOrCode OR d.province_code = :provinceSlugOrCode)
              AND (:category = 'all' OR p.category = :category)
            ORDER BY
                r.ranking_score DESC,
                r.review_part DESC,
                p.place_id ASC
            LIMIT :limit OFFSET :offset
            """, nativeQuery = true)
    List<PlaceProjection> findRecommendations(
            @Param("provinceSlugOrCode") String provinceSlugOrCode,
            @Param("category") String category,
            @Param("limit") int limit,
            @Param("offset") int offset,
            @Param("safePhotoOnly") boolean safePhotoOnly
    );

    @Query(value = """
            SELECT
                p.place_id AS "placeId",
                p.source,
                p.source_id AS "sourceId",
                p.name,
                p.category,
                p.subcategory,
                p.address,
                p.phone,
                p.website,
                p.opening_hours AS "openingHours",
                p.province_code AS "provinceCode",
                d.name AS "provinceName",
                d.slug AS "provinceSlug",
                p.latitude,
                p.longitude,
                p.rating,
                p.review_count AS "reviewCount",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_url ELSE NULL END AS "photoUrl",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_source ELSE NULL END AS "photoSource",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_attribution ELSE NULL END AS "photoAttribution",
                r.ranking_score AS "rankingScore",
                ROUND(similarity(p.name, :q)::numeric, 4) AS "textSimilarity",
                ROUND((0.55 * similarity(p.name, :q) + 0.45 * r.ranking_score)::numeric, 4) AS "combinedSearchScore",
                (c.place_id IS NOT NULL) AS "hasContent",
                c.language AS "contentLanguage"
            FROM analytics.places_v2 p
            INNER JOIN analytics.place_rankings r ON r.place_id = p.place_id
            INNER JOIN analytics.destinations_v2 d ON d.province_code = p.province_code
            LEFT JOIN analytics.place_contents c ON c.place_id = p.place_id
            WHERE (
                    p.name ILIKE '%' || :q || '%'
                    OR similarity(p.name, :q) >= 0.25
                  )
              AND (CAST(:provinceCode AS text) IS NULL OR p.province_code = CAST(:provinceCode AS text))
              AND (CAST(:category AS text) IS NULL OR p.category = CAST(:category AS text))
            ORDER BY
                (p.name ILIKE :q || '%') DESC,
                "combinedSearchScore" DESC,
                r.ranking_score DESC,
                p.place_id ASC
            LIMIT :limit
            """, nativeQuery = true)
    List<PlaceProjection> searchPlacesHybrid(
            @Param("q") String q,
            @Param("provinceCode") String provinceCode,
            @Param("category") String category,
            @Param("limit") int limit,
            @Param("safePhotoOnly") boolean safePhotoOnly
    );

    @Query(value = """
            SELECT
                p.place_id AS "placeId",
                p.source,
                p.source_id AS "sourceId",
                p.name,
                p.category,
                p.subcategory,
                p.address,
                p.phone,
                p.website,
                p.opening_hours AS "openingHours",
                p.latitude,
                p.longitude,
                p.province_code AS "provinceCode",
                d.name AS "provinceName",
                d.slug AS "provinceSlug",
                p.rating,
                p.review_count AS "reviewCount",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_url ELSE NULL END AS "photoUrl",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_source ELSE NULL END AS "photoSource",
                CASE WHEN (:safePhotoOnly = false OR p.photo_source = 'wikimedia_commons') THEN p.photo_attribution ELSE NULL END AS "photoAttribution",
                r.ranking_score AS "rankingScore",
                ROUND(
                    ST_Distance(
                        p.geometry::geography,
                        ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
                    )::numeric,
                    1
                ) AS "distanceMeters",
                (c.place_id IS NOT NULL) AS "hasContent",
                c.language AS "contentLanguage"
            FROM analytics.places_v2 p
            INNER JOIN analytics.place_rankings r ON r.place_id = p.place_id
            LEFT JOIN analytics.destinations_v2 d ON d.province_code = p.province_code
            LEFT JOIN analytics.place_contents c ON c.place_id = p.place_id
            WHERE p.geometry && ST_Expand(ST_SetSRID(ST_MakePoint(:lon, :lat), 4326), :radiusMeters / 111320.0)
              AND ST_DWithin(
                    p.geometry::geography,
                    ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                    :radiusMeters
                  )
              AND (CAST(:category AS text) IS NULL OR p.category = CAST(:category AS text))
              AND (CAST(:excludePlaceId AS bigint) IS NULL OR p.place_id <> CAST(:excludePlaceId AS bigint))
            ORDER BY
                r.ranking_score DESC,
                "distanceMeters" ASC,
                p.place_id ASC
            LIMIT :limit
            """, nativeQuery = true)
    List<PlaceProjection> findNearbyPlaces(
            @Param("lat") double lat,
            @Param("lon") double lon,
            @Param("radiusMeters") int radiusMeters,
            @Param("category") String category,
            @Param("excludePlaceId") Long excludePlaceId,
            @Param("limit") int limit,
            @Param("safePhotoOnly") boolean safePhotoOnly
    );

    @Query(value = """
            INSERT INTO analytics.places_v2 (
                source,
                source_id,
                fetched_at,
                name,
                category,
                subcategory,
                address,
                phone,
                website,
                opening_hours,
                latitude,
                longitude,
                geometry,
                province_code,
                province_method,
                rating,
                review_count,
                photo_url,
                created_at,
                updated_at
            )
            SELECT
                'manual',
                :sourceId,
                NOW(),
                :name,
                :category,
                CAST(:subcategory AS varchar(100)),
                CAST(:address AS text),
                CAST(:phone AS text),
                CAST(:website AS text),
                CAST(:openingHours AS text),
                CAST(:latitude AS double precision),
                CAST(:longitude AS double precision),
                ST_SetSRID(ST_MakePoint(CAST(:longitude AS double precision), CAST(:latitude AS double precision)), 4326),
                d.province_code,
                CASE
                    WHEN ST_Covers(d.geometry, ST_SetSRID(ST_MakePoint(CAST(:longitude AS double precision), CAST(:latitude AS double precision)), 4326))
                    THEN 'within'
                    ELSE 'nearest'
                END,
                CAST(:rating AS numeric(3,2)),
                CAST(:reviewCount AS integer),
                CAST(:photoUrl AS text),
                NOW(),
                NOW()
            FROM analytics.destinations_v2 d
            WHERE d.province_code = :provinceCode
            RETURNING place_id
            """, nativeQuery = true)
    Long insertManualPlace(
            @Param("sourceId") String sourceId,
            @Param("name") String name,
            @Param("category") String category,
            @Param("subcategory") String subcategory,
            @Param("address") String address,
            @Param("phone") String phone,
            @Param("website") String website,
            @Param("openingHours") String openingHours,
            @Param("latitude") Double latitude,
            @Param("longitude") Double longitude,
            @Param("provinceCode") String provinceCode,
            @Param("rating") BigDecimal rating,
            @Param("reviewCount") Integer reviewCount,
            @Param("photoUrl") String photoUrl
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            INSERT INTO analytics.place_rankings (
                place_id,
                ranking_score,
                subcat_part,
                wiki_part,
                rating_part,
                review_part,
                formula_version,
                computed_at
            )
            VALUES (
                :placeId,
                CAST(:rankingScore AS numeric(5,4)),
                0.5000,
                0.0000,
                CAST(:ratingPart AS numeric(5,4)),
                0.0000,
                'manual_admin_v1',
                NOW()
            )
            ON CONFLICT (place_id) DO NOTHING
            """, nativeQuery = true)
    int insertDefaultPlaceRanking(
            @Param("placeId") Long placeId,
            @Param("rankingScore") BigDecimal rankingScore,
            @Param("ratingPart") BigDecimal ratingPart
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE analytics.places_v2 p
            SET name = :name,
                category = :category,
                subcategory = CAST(:subcategory AS varchar(100)),
                address = CAST(:address AS text),
                phone = CAST(:phone AS text),
                website = CAST(:website AS text),
                opening_hours = CAST(:openingHours AS text),
                latitude = CAST(:latitude AS double precision),
                longitude = CAST(:longitude AS double precision),
                geometry = ST_SetSRID(ST_MakePoint(CAST(:longitude AS double precision), CAST(:latitude AS double precision)), 4326),
                province_code = d.province_code,
                province_method = CASE
                    WHEN ST_Covers(d.geometry, ST_SetSRID(ST_MakePoint(CAST(:longitude AS double precision), CAST(:latitude AS double precision)), 4326))
                    THEN 'within'
                    ELSE 'nearest'
                END,
                rating = CAST(:rating AS numeric(3,2)),
                review_count = CAST(:reviewCount AS integer),
                photo_url = CAST(:photoUrl AS text),
                updated_at = NOW()
            FROM analytics.destinations_v2 d
            WHERE p.place_id = :placeId
              AND d.province_code = :provinceCode
            """, nativeQuery = true)
    int updatePlaceById(
            @Param("placeId") Long placeId,
            @Param("name") String name,
            @Param("category") String category,
            @Param("subcategory") String subcategory,
            @Param("address") String address,
            @Param("phone") String phone,
            @Param("website") String website,
            @Param("openingHours") String openingHours,
            @Param("latitude") Double latitude,
            @Param("longitude") Double longitude,
            @Param("provinceCode") String provinceCode,
            @Param("rating") BigDecimal rating,
            @Param("reviewCount") Integer reviewCount,
            @Param("photoUrl") String photoUrl
    );

    @Query("SELECT p FROM Place p LEFT JOIN FETCH p.destination WHERE p.placeId IN :placeIds")
    List<Place> findAllByIdInWithDestination(@Param("placeIds") Collection<Long> placeIds);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "DELETE FROM analytics.places_v2 WHERE place_id = :placeId", nativeQuery = true)
    int deletePlaceById(@Param("placeId") Long placeId);
}
