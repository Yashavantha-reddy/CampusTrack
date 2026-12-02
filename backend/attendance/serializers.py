"""Serializers for Faculty attendance marking, history, audit trails, and correction requests."""

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers

from academics.models import FacultyAllocation, StudentProfile
from .models import (
    AttendanceAuditLog,
    AttendanceRecord,
    AttendanceSession,
    CorrectionRequest,
)
from .telegram_service import notify_absent_students, notify_correction_reviewed


class FacultyAllocationSummarySerializer(serializers.ModelSerializer):
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    subject_type = serializers.CharField(source="subject.subject_type", read_only=True)
    credits = serializers.IntegerField(source="subject.credits", read_only=True)
    section_id = serializers.IntegerField(source="section.id", read_only=True)
    section_name = serializers.CharField(source="section.name", read_only=True)
    semester_number = serializers.IntegerField(source="section.semester.number", read_only=True)
    course_code = serializers.CharField(source="section.semester.course.code", read_only=True)
    course_name = serializers.CharField(source="section.semester.course.name", read_only=True)
    academic_year_name = serializers.CharField(
        source="section.semester.academic_year.name", read_only=True
    )
    student_count = serializers.SerializerMethodField()
    sessions_count = serializers.IntegerField(source="attendance_sessions.count", read_only=True)

    class Meta:
        model = FacultyAllocation
        fields = (
            "id",
            "subject_code",
            "subject_name",
            "subject_type",
            "credits",
            "section_id",
            "section_name",
            "semester_number",
            "course_code",
            "course_name",
            "academic_year_name",
            "student_count",
            "sessions_count",
            "is_active",
        )

    def get_student_count(self, obj) -> int:
        return obj.section.students.filter(is_active=True).count()


class SectionStudentRosterSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = StudentProfile
        fields = (
            "id",
            "registration_number",
            "roll_number",
            "full_name",
            "email",
        )


class AttendanceRecordItemInputSerializer(serializers.Serializer):
    student = serializers.IntegerField()
    status = serializers.ChoiceField(choices=AttendanceRecord.Status.choices)
    remarks = serializers.CharField(required=False, allow_blank=True, max_length=200)


class AttendanceRecordDetailSerializer(serializers.ModelSerializer):
    student_id = serializers.IntegerField(source="student.id", read_only=True)
    registration_number = serializers.CharField(
        source="student.registration_number", read_only=True
    )
    roll_number = serializers.CharField(source="student.roll_number", read_only=True)
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)

    class Meta:
        model = AttendanceRecord
        fields = (
            "id",
            "student_id",
            "registration_number",
            "roll_number",
            "student_name",
            "status",
            "remarks",
            "updated_at",
        )


class AttendanceAuditLogSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(
        source="record.student.user.full_name", read_only=True
    )
    registration_number = serializers.CharField(
        source="record.student.registration_number", read_only=True
    )
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True)

    class Meta:
        model = AttendanceAuditLog
        fields = (
            "id",
            "record_id",
            "student_name",
            "registration_number",
            "previous_status",
            "new_status",
            "changed_by_name",
            "reason",
            "changed_at",
        )


class AttendanceSessionListSerializer(serializers.ModelSerializer):
    subject_code = serializers.CharField(source="allocation.subject.code", read_only=True)
    subject_name = serializers.CharField(source="allocation.subject.name", read_only=True)
    section_name = serializers.CharField(source="allocation.section.name", read_only=True)
    course_code = serializers.CharField(
        source="allocation.section.semester.course.code", read_only=True
    )
    semester_number = serializers.IntegerField(
        source="allocation.section.semester.number", read_only=True
    )
    faculty_name = serializers.CharField(
        source="allocation.faculty.user.full_name", read_only=True
    )
    present_count = serializers.IntegerField(read_only=True)
    absent_count = serializers.IntegerField(read_only=True)
    on_duty_count = serializers.IntegerField(read_only=True)
    total_count = serializers.IntegerField(read_only=True)
    time_display = serializers.CharField(read_only=True)

    class Meta:
        model = AttendanceSession
        fields = (
            "id",
            "allocation",
            "date",
            "start_time",
            "end_time",
            "time_display",
            "period_label",
            "topic",
            "subject_code",
            "subject_name",
            "section_name",
            "course_code",
            "semester_number",
            "faculty_name",
            "present_count",
            "absent_count",
            "on_duty_count",
            "total_count",
            "created_at",
            "updated_at",
        )


class AttendanceSessionCreateSerializer(serializers.Serializer):
    allocation = serializers.PrimaryKeyRelatedField(
        queryset=FacultyAllocation.objects.select_related("faculty", "section", "subject").all()
    )
    date = serializers.DateField()
    start_time = serializers.TimeField(required=False, allow_null=True)
    end_time = serializers.TimeField(required=False, allow_null=True)
    period_label = serializers.CharField(max_length=40, default="Session 1")
    topic = serializers.CharField(max_length=200, required=False, allow_blank=True)
    records = AttendanceRecordItemInputSerializer(many=True, allow_empty=False)

    def validate(self, attrs):
        request = self.context["request"]
        allocation = attrs["allocation"]

        if attrs.get("end_time") and not attrs.get("start_time"):
            raise serializers.ValidationError(
                {"start_time": "Start time is required when end time is provided."}
            )
        if attrs.get("start_time") and attrs.get("end_time") and attrs["end_time"] <= attrs["start_time"]:
            raise serializers.ValidationError(
                {"end_time": "End time must be after start time."}
            )

        if not allocation.is_active:
            raise serializers.ValidationError({"allocation": "This allocation is inactive."})
        if allocation.faculty.user_id != request.user.id:
            raise serializers.ValidationError(
                {"allocation": "You can only mark attendance for your own allocated classes."}
            )

        period_label = (attrs.get("period_label") or "Session 1").strip()
        if AttendanceSession.objects.filter(
            allocation=allocation, date=attrs["date"], period_label=period_label
        ).exists():
            raise serializers.ValidationError(
                {
                    "detail": (
                        f"Attendance for {allocation.subject.code} ({period_label}) on "
                        f"{attrs['date']} has already been recorded. Open History to edit it."
                    )
                }
            )

        section_student_ids = set(
            StudentProfile.objects.filter(
                Q(section=allocation.section) | Q(enrolled_sections=allocation.section),
                is_active=True,
            ).values_list("id", flat=True)
        )
        seen_students = set()
        for item in attrs["records"]:
            sid = item["student"]
            if sid not in section_student_ids:
                raise serializers.ValidationError(
                    {"records": f"Student ID {sid} does not belong to this section."}
                )
            if sid in seen_students:
                raise serializers.ValidationError(
                    {"records": f"Duplicate student entry for Student ID {sid}."}
                )
            seen_students.add(sid)

        attrs["period_label"] = period_label
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        records_data = validated_data.pop("records")
        session = AttendanceSession.objects.create(
            allocation=validated_data["allocation"],
            date=validated_data["date"],
            start_time=validated_data.get("start_time"),
            end_time=validated_data.get("end_time"),
            period_label=validated_data["period_label"],
            topic=validated_data.get("topic", ""),
            marked_by=request.user,
        )

        record_objs = [
            AttendanceRecord(
                session=session,
                student_id=item["student"],
                status=item["status"],
                remarks=(item.get("remarks") or "").strip(),
            )
            for item in records_data
        ]
        created_records = AttendanceRecord.objects.bulk_create(record_objs)

        audit_logs = [
            AttendanceAuditLog(
                record=rec,
                previous_status="",
                new_status=rec.status,
                changed_by=request.user,
                reason="Initial attendance marking",
            )
            for rec in created_records
        ]
        AttendanceAuditLog.objects.bulk_create(audit_logs)

        session_id = session.id

        def _send_alerts():
            recs = AttendanceRecord.objects.filter(
                session_id=session_id, status=AttendanceRecord.Status.ABSENT
            ).select_related("student", "student__user")
            notify_absent_students(session, recs)

        transaction.on_commit(_send_alerts)
        return session


class AttendanceSessionUpdateSerializer(serializers.Serializer):
    start_time = serializers.TimeField(required=False, allow_null=True)
    end_time = serializers.TimeField(required=False, allow_null=True)
    topic = serializers.CharField(max_length=200, required=False, allow_blank=True)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True)
    records = AttendanceRecordItemInputSerializer(many=True, required=False)

    def validate(self, attrs):
        start_time = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end_time = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if end_time and not start_time:
            raise serializers.ValidationError(
                {"start_time": "Start time is required when end time is provided."}
            )
        if start_time and end_time and end_time <= start_time:
            raise serializers.ValidationError(
                {"end_time": "End time must be after start time."}
            )
        return attrs

    @transaction.atomic
    def update(self, instance: AttendanceSession, validated_data):
        request = self.context["request"]
        reason = (validated_data.get("reason") or "Manual edit by faculty").strip()

        session_fields = []
        for field in ("start_time", "end_time", "topic"):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
                session_fields.append(field)
        if session_fields:
            instance.save(update_fields=[*session_fields, "updated_at"])

        if "records" in validated_data:
            existing_map = {
                rec.student_id: rec
                for rec in instance.records.select_for_update()
                .select_related("student", "student__user")
                .all()
            }
            new_logs = []
            newly_absent_ids = []
            for item in validated_data["records"]:
                rec = existing_map.get(item["student"])
                if not rec:
                    raise serializers.ValidationError(
                        {"records": f"Student ID {item['student']} is not part of this session."}
                    )
                new_status = item["status"]
                new_remarks = (item.get("remarks") or "").strip()
                if rec.status != new_status or rec.remarks != new_remarks:
                    prev_status = rec.status
                    rec.status = new_status
                    rec.remarks = new_remarks
                    rec.save(update_fields=["status", "remarks", "updated_at"])
                    if prev_status != new_status:
                        new_logs.append(
                            AttendanceAuditLog(
                                record=rec,
                                previous_status=prev_status,
                                new_status=new_status,
                                changed_by=request.user,
                                reason=reason,
                            )
                        )
                        if new_status == AttendanceRecord.Status.ABSENT:
                            newly_absent_ids.append(rec.id)
            if new_logs:
                AttendanceAuditLog.objects.bulk_create(new_logs)
            if newly_absent_ids:
                def _send_edit_alerts():
                    recs = AttendanceRecord.objects.filter(
                        id__in=newly_absent_ids
                    ).select_related("student", "student__user")
                    notify_absent_students(instance, recs)

                transaction.on_commit(_send_edit_alerts)

        return instance


class FacultyCorrectionRequestSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)
    registration_number = serializers.CharField(
        source="student.registration_number", read_only=True
    )
    current_status = serializers.CharField(source="record.status", read_only=True)
    session_id = serializers.IntegerField(source="record.session_id", read_only=True)
    session_date = serializers.DateField(source="record.session.date", read_only=True)
    time_display = serializers.CharField(source="record.session.time_display", read_only=True)
    period_label = serializers.CharField(
        source="record.session.period_label", read_only=True
    )
    subject_code = serializers.CharField(
        source="record.session.allocation.subject.code", read_only=True
    )
    subject_name = serializers.CharField(
        source="record.session.allocation.subject.name", read_only=True
    )
    section_name = serializers.CharField(
        source="record.session.allocation.section.name", read_only=True
    )
    reviewed_by_name = serializers.CharField(
        source="reviewed_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = CorrectionRequest
        fields = (
            "id",
            "record",
            "session_id",
            "student_name",
            "registration_number",
            "subject_code",
            "subject_name",
            "section_name",
            "session_date",
            "time_display",
            "period_label",
            "current_status",
            "requested_status",
            "reason",
            "status",
            "review_remarks",
            "reviewed_by_name",
            "reviewed_at",
            "created_at",
        )


class CorrectionReviewInputSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(
        choices=[
            (CorrectionRequest.RequestStatus.APPROVED, "Approved"),
            (CorrectionRequest.RequestStatus.REJECTED, "Rejected"),
        ]
    )
    review_remarks = serializers.CharField(required=False, allow_blank=True, max_length=500)

    @transaction.atomic
    def apply_review(self, correction: CorrectionRequest, reviewer):
        if correction.status != CorrectionRequest.RequestStatus.PENDING:
            raise serializers.ValidationError(
                {"detail": "This correction request has already been reviewed."}
            )

        decision = self.validated_data["decision"]
        remarks = (self.validated_data.get("review_remarks") or "").strip()

        correction.status = decision
        correction.review_remarks = remarks
        correction.reviewed_by = reviewer
        correction.reviewed_at = timezone.now()
        correction.save(
            update_fields=[
                "status",
                "review_remarks",
                "reviewed_by",
                "reviewed_at",
                "updated_at",
            ]
        )

        if decision == CorrectionRequest.RequestStatus.APPROVED:
            rec = correction.record
            if rec.status != correction.requested_status:
                prev_status = rec.status
                rec.status = correction.requested_status
                rec.save(update_fields=["status", "updated_at"])
                AttendanceAuditLog.objects.create(
                    record=rec,
                    previous_status=prev_status,
                    new_status=rec.status,
                    changed_by=reviewer,
                    reason=f"Correction request #{correction.id} approved"
                    + (f": {remarks}" if remarks else ""),
                )

        correction_id = correction.id

        def _notify_student():
            fresh = CorrectionRequest.objects.select_related(
                "student", "record", "record__session", "record__session__allocation__subject"
            ).get(pk=correction_id)
            notify_correction_reviewed(fresh)

        transaction.on_commit(_notify_student)
        return correction


class StudentAttendanceHistorySerializer(serializers.ModelSerializer):
    session_id = serializers.IntegerField(source="session.id", read_only=True)
    date = serializers.DateField(source="session.date", read_only=True)
    start_time = serializers.TimeField(source="session.start_time", read_only=True)
    end_time = serializers.TimeField(source="session.end_time", read_only=True)
    time_display = serializers.CharField(source="session.time_display", read_only=True)
    period_label = serializers.CharField(source="session.period_label", read_only=True)
    topic = serializers.CharField(source="session.topic", read_only=True)
    subject_id = serializers.IntegerField(source="session.allocation.subject_id", read_only=True)
    subject_code = serializers.CharField(source="session.allocation.subject.code", read_only=True)
    subject_name = serializers.CharField(source="session.allocation.subject.name", read_only=True)
    faculty_name = serializers.CharField(
        source="session.allocation.faculty.user.full_name", read_only=True
    )
    has_pending_request = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceRecord
        fields = (
            "id",
            "session_id",
            "date",
            "start_time",
            "end_time",
            "time_display",
            "period_label",
            "topic",
            "subject_id",
            "subject_code",
            "subject_name",
            "faculty_name",
            "status",
            "remarks",
            "has_pending_request",
            "updated_at",
        )

    def get_has_pending_request(self, obj) -> bool:
        return any(
            req.status == CorrectionRequest.RequestStatus.PENDING
            for req in obj.correction_requests.all()
        )


class StudentCorrectionRequestSerializer(serializers.ModelSerializer):
    subject_code = serializers.CharField(
        source="record.session.allocation.subject.code", read_only=True
    )
    subject_name = serializers.CharField(
        source="record.session.allocation.subject.name", read_only=True
    )
    faculty_name = serializers.CharField(
        source="record.session.allocation.faculty.user.full_name", read_only=True
    )
    session_date = serializers.DateField(source="record.session.date", read_only=True)
    time_display = serializers.CharField(source="record.session.time_display", read_only=True)
    period_label = serializers.CharField(source="record.session.period_label", read_only=True)
    current_status = serializers.CharField(source="record.status", read_only=True)
    reviewed_by_name = serializers.CharField(
        source="reviewed_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = CorrectionRequest
        fields = (
            "id",
            "record",
            "subject_code",
            "subject_name",
            "faculty_name",
            "session_date",
            "time_display",
            "period_label",
            "current_status",
            "requested_status",
            "reason",
            "status",
            "review_remarks",
            "reviewed_by_name",
            "reviewed_at",
            "created_at",
        )
        read_only_fields = (
            "id",
            "status",
            "review_remarks",
            "reviewed_by_name",
            "reviewed_at",
            "created_at",
        )


class StudentCorrectionCreateSerializer(serializers.Serializer):
    record = serializers.PrimaryKeyRelatedField(
        queryset=AttendanceRecord.objects.select_related("student", "session").all()
    )
    requested_status = serializers.ChoiceField(choices=AttendanceRecord.Status.choices)
    reason = serializers.CharField(min_length=5, max_length=1000)

    def validate(self, attrs):
        student_profile = self.context["student_profile"]
        record = attrs["record"]

        if record.student_id != student_profile.id:
            raise serializers.ValidationError(
                {"record": "You can only request corrections for your own attendance records."}
            )
        if attrs["requested_status"] == record.status:
            raise serializers.ValidationError(
                {
                    "requested_status": (
                        f"Your attendance is already marked as {record.get_status_display()}."
                    )
                }
            )
        if CorrectionRequest.objects.filter(
            record=record, status=CorrectionRequest.RequestStatus.PENDING
        ).exists():
            raise serializers.ValidationError(
                {"detail": "A pending correction request already exists for this class session."}
            )
        return attrs

    def create(self, validated_data):
        return CorrectionRequest.objects.create(
            record=validated_data["record"],
            student=self.context["student_profile"],
            requested_status=validated_data["requested_status"],
            reason=validated_data["reason"].strip(),
        )

