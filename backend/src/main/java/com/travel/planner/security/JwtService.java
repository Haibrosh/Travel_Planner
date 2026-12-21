package com.travel.planner.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;

/**
 * Xử lý toàn bộ logic liên quan đến JSON Web Token (Sinh, giải mã, kiểm tra hạn).
 */
@Service
public class JwtService {

    public static final String INVITE_TOKEN_SUBJECT = "trip-invite";
    private static final String DEV_FALLBACK_SECRET =
            "84518923c5837651a51187493a3848b61c15f91752b5757b32d20b601f2f8118";

    @Value("${jwt.secret}")
    private String secretKey;

    @Value("${jwt.expiration}")
    private long jwtExpiration;

    @Autowired(required = false)
    private Environment environment;

    @PostConstruct
    public void validateConfiguration() {
        if (secretKey == null || secretKey.isBlank()) {
            throw new IllegalStateException("Cấu hình jwt.secret không được để trống.");
        }
        if (jwtExpiration <= 0) {
            throw new IllegalStateException("Cấu hình jwt.expiration phải lớn hơn 0.");
        }
        if (CorsOriginValidator.isProductionProfile(environment)) {
            if (DEV_FALLBACK_SECRET.equals(secretKey.trim())) {
                throw new IllegalStateException(
                        "Không được phép sử dụng JWT_SECRET mặc định của môi trường dev trên Production.");
            }
            if (decodeRawSecretBytes().length < 32) {
                throw new IllegalStateException(
                        "JWT_SECRET trên Production phải có độ dài tối thiểu 32 bytes (256-bit).");
            }
        }
    }

    // Trích xuất email (subject) từ trong Token
    public String extractUsername(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = extractAllClaims(token);
        return claimsResolver.apply(claims);
    }

    // Sinh token mới cho user
    public String generateToken(UserDetails userDetails) {
        return generateToken(new HashMap<>(), userDetails);
    }

    public String generateToken(Map<String, Object> extraClaims, UserDetails userDetails) {
        return Jwts.builder()
                .claims(extraClaims)
                .subject(userDetails.getUsername())
                .issuedAt(new Date(System.currentTimeMillis()))
                .expiration(new Date(System.currentTimeMillis() + jwtExpiration))
                .signWith(getSignInKey())
                .compact();
    }

    // Kiểm tra tính hợp lệ của token đối với User
    public boolean isTokenValid(String token, UserDetails userDetails) {
        if (token == null || token.isBlank() || userDetails == null) {
            return false;
        }
        try {
            Claims claims = extractAllClaims(token);
            String subject = claims.getSubject();
            if (subject == null || subject.isBlank()
                    || INVITE_TOKEN_SUBJECT.equals(subject)
                    || claims.get("tripId") != null) {
                return false;
            }
            Date expiration = claims.getExpiration();
            if (expiration == null || !expiration.after(new Date())) {
                return false;
            }
            return subject.equals(userDetails.getUsername());
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSignInKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    // Hàm đặc biệt: Chuyển đổi chuỗi bí mật thành SecretKey an toàn (hỗ trợ cả Base64 và Plain text)
    private SecretKey getSignInKey() {
        byte[] keyBytes = decodeRawSecretBytes();
        if (keyBytes.length < 32) {
            byte[] padded = new byte[32];
            System.arraycopy(keyBytes, 0, padded, 0, keyBytes.length);
            keyBytes = padded;
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }

    private byte[] decodeRawSecretBytes() {
        try {
            return Decoders.BASE64.decode(secretKey);
        } catch (Exception e) {
            return secretKey.getBytes(StandardCharsets.UTF_8);
        }
    }
}
