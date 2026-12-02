"""Role-based access control permissions for CampusTrack."""

from rest_framework.permissions import BasePermission

from .models import User


class HasRolePermission(BasePermission):
    """Base permission checking whether the authenticated user has an allowed role."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and request.user.role in self.allowed_roles
        )


class IsAdminRole(HasRolePermission):
    allowed_roles = (User.Role.ADMIN,)
    message = "Only administrators can access this resource."


class IsFacultyRole(HasRolePermission):
    allowed_roles = (User.Role.FACULTY,)
    message = "Only faculty members can access this resource."


class IsStudentRole(HasRolePermission):
    allowed_roles = (User.Role.STUDENT,)
    message = "Only students can access this resource."


class IsAdminOrFacultyRole(HasRolePermission):
    allowed_roles = (User.Role.ADMIN, User.Role.FACULTY)
    message = "Only administrators or faculty members can access this resource."
