package com.marlowefinch.ops;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/** Hand-written checks for the query parameters shared by the controllers (TODO-232). */
public final class RequestValidator {

    public static final int MAX_SPAN_DAYS = 366;
    public static final int MIN_LIMIT = 1;
    public static final int MAX_LIMIT = 500;

    private RequestValidator() {
    }

    /** Resolves the range or throws {@link InvalidRequestException}. */
    public static DateRange dateRange(String from, String to, Clock clock) {
        List<String> errors = new ArrayList<>();
        DateRange range = dateRange(from, to, clock, errors);
        throwIfAny(errors);
        return range;
    }

    /** Resolves the range and the limit, reporting every problem together. */
    public static int limit(String from, String to, String limit, Clock clock, int defaultLimit,
                            java.util.function.Consumer<DateRange> rangeOut) {
        List<String> errors = new ArrayList<>();
        DateRange range = dateRange(from, to, clock, errors);
        int value = limit(limit, defaultLimit, errors);
        throwIfAny(errors);
        rangeOut.accept(range);
        return value;
    }

    static DateRange dateRange(String from, String to, Clock clock, List<String> errors) {
        LocalDate today = LocalDate.now(clock);
        LocalDate end = today;
        LocalDate start = today.minusDays(DateRange.DEFAULT_DAYS);
        boolean ok = true;
        if (!isBlank(to)) {
            try {
                end = LocalDate.parse(to.trim());
            } catch (DateTimeParseException e) {
                errors.add("to must be an ISO date (YYYY-MM-DD)");
                ok = false;
            }
        }
        if (!isBlank(from)) {
            try {
                start = LocalDate.parse(from.trim());
            } catch (DateTimeParseException e) {
                errors.add("from must be an ISO date (YYYY-MM-DD)");
                ok = false;
            }
        }
        if (ok) {
            if (start.isAfter(end)) {
                errors.add("from must be on or before to");
                ok = false;
            } else if (ChronoUnit.DAYS.between(start, end) > MAX_SPAN_DAYS) {
                errors.add("range must span at most " + MAX_SPAN_DAYS + " days");
                ok = false;
            }
        }
        return new DateRange(start, end);
    }

    static int limit(String raw, int defaultLimit, List<String> errors) {
        if (isBlank(raw)) {
            return defaultLimit;
        }
        try {
            int v = Integer.parseInt(raw.trim());
            if (v >= MIN_LIMIT && v <= MAX_LIMIT) {
                return v;
            }
        } catch (NumberFormatException ignored) {
            // fall through to the error below
        }
        errors.add("limit must be an integer between " + MIN_LIMIT + " and " + MAX_LIMIT);
        return defaultLimit;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static void throwIfAny(List<String> errors) {
        if (!errors.isEmpty()) {
            throw new InvalidRequestException(errors);
        }
    }
}
