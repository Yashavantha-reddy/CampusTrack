"""Shared attendance percentage, shortage/margin predictions, and student summary helpers."""

import math
from django.db.models import Count, Q


def calculate_attendance_stats(
    present_count: int,
    absent_count: int,
    on_duty_count: int,
    threshold: int = 75,
) -> dict:
    """
    Calculate attendance percentage and eligibility predictions.

    Both PRESENT and ON_DUTY count as attended classes.
    Returns percentage (0-100 rounded to 2 decimals), classes_needed to reach
    threshold, and classes_can_miss while staying >= threshold.
    """
    attended = present_count + on_duty_count
    total = attended + absent_count

    if total == 0:
        return {
            "present": 0,
            "absent": 0,
            "on_duty": 0,
            "attended": 0,
            "total": 0,
            "percentage": None,
            "is_eligible": True,
            "classes_needed": 0,
            "classes_can_miss": 0,
        }

    percentage = round((attended / total) * 100, 2)
    t_ratio = threshold / 100.0
    is_eligible = percentage >= threshold

    classes_needed = 0
    classes_can_miss = 0

    if not is_eligible and t_ratio < 1.0:
        raw_needed = (t_ratio * total - attended) / (1.0 - t_ratio)
        classes_needed = max(0, math.ceil(raw_needed - 1e-9))
    elif not is_eligible and t_ratio >= 1.0:
        classes_needed = absent_count
    elif is_eligible and t_ratio > 0:
        raw_miss = (attended / t_ratio) - total
        classes_can_miss = max(0, math.floor(raw_miss + 1e-9))

    return {
        "present": present_count,
        "absent": absent_count,
        "on_duty": on_duty_count,
        "attended": attended,
        "total": total,
        "percentage": percentage,
        "is_eligible": is_eligible,
        "classes_needed": classes_needed,
        "classes_can_miss": classes_can_miss,
    }


def build_student_attendance_summary(student_profile, threshold: int = 75) -> dict:
    """Build overall and subject-wise attendance stats for a student from PostgreSQL records."""
    from academics.models import FacultyAllocation
    from attendance.models import AttendanceRecord

    allocations = (
        FacultyAllocation.objects.filter(
            section_id__in=student_profile.all_section_ids, is_active=True
        )
        .select_related("subject", "faculty__user", "section__semester__course")
        .order_by("subject__code")
    )

    records_agg = (
        AttendanceRecord.objects.filter(student=student_profile)
        .values("session__allocation__subject_id")
        .annotate(
            present=Count("id", filter=Q(status=AttendanceRecord.Status.PRESENT)),
            absent=Count("id", filter=Q(status=AttendanceRecord.Status.ABSENT)),
            on_duty=Count("id", filter=Q(status=AttendanceRecord.Status.ON_DUTY)),
        )
    )
    agg_by_subject = {row["session__allocation__subject_id"]: row for row in records_agg}

    subjects_summary = []
    seen_subject_ids = set()
    total_present = 0
    total_absent = 0
    total_od = 0

    for alloc in allocations:
        sub = alloc.subject
        seen_subject_ids.add(sub.id)
        counts = agg_by_subject.get(sub.id, {"present": 0, "absent": 0, "on_duty": 0})
        p, a, od = counts["present"], counts["absent"], counts["on_duty"]
        total_present += p
        total_absent += a
        total_od += od
        stats = calculate_attendance_stats(p, a, od, threshold=threshold)
        subjects_summary.append(
            {
                "subject_id": sub.id,
                "subject_code": sub.code,
                "subject_name": sub.name,
                "course_code": alloc.section.semester.course.code,
                "subject_type": sub.subject_type,
                "credits": sub.credits,
                "faculty_name": alloc.faculty.user.full_name,
                **stats,
            }
        )

    # Include any subjects where the student has historical records even if allocation changed
    extra_subject_ids = [sid for sid in agg_by_subject if sid not in seen_subject_ids]
    if extra_subject_ids:
        from academics.models import Subject

        for sub in Subject.objects.filter(id__in=extra_subject_ids).order_by("code"):
            counts = agg_by_subject[sub.id]
            p, a, od = counts["present"], counts["absent"], counts["on_duty"]
            total_present += p
            total_absent += a
            total_od += od
            stats = calculate_attendance_stats(p, a, od, threshold=threshold)
            subjects_summary.append(
                {
                    "subject_id": sub.id,
                    "subject_code": sub.code,
                    "subject_name": sub.name,
                    "subject_type": sub.subject_type,
                    "credits": sub.credits,
                    "faculty_name": "—",
                    **stats,
                }
            )

    overall = calculate_attendance_stats(
        total_present, total_absent, total_od, threshold=threshold
    )
    shortage_subjects = [
        s for s in subjects_summary if s["total"] > 0 and not s["is_eligible"]
    ]

    return {
        "threshold": threshold,
        "overall": overall,
        "subjects": subjects_summary,
        "shortage_subjects": shortage_subjects,
    }


def build_student_roster_attendance_rows(
    students_qs,
    records_qs,
    threshold: int = 75,
) -> list[dict]:
    """Aggregate attendance counts per student across a filtered AttendanceRecord queryset."""
    agg = (
        records_qs.values("student_id")
        .annotate(
            present=Count("id", filter=Q(status="PRESENT")),
            absent=Count("id", filter=Q(status="ABSENT")),
            on_duty=Count("id", filter=Q(status="ON_DUTY")),
        )
    )
    agg_map = {row["student_id"]: row for row in agg}

    rows = []
    for stu in students_qs.select_related(
        "user", "department", "course", "section", "section__semester"
    ):
        counts = agg_map.get(stu.id, {"present": 0, "absent": 0, "on_duty": 0})
        stats = calculate_attendance_stats(
            counts["present"], counts["absent"], counts["on_duty"], threshold=threshold
        )
        rows.append(
            {
                "student_id": stu.id,
                "registration_number": stu.registration_number,
                "full_name": stu.user.full_name,
                "department_code": stu.department.code,
                "course_code": stu.course.code,
                "semester_number": stu.section.semester.number,
                "section_name": stu.section.name,
                **stats,
            }
        )
    return rows

