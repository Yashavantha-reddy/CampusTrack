import { useState } from "react";
import apiClient from "../api/client";
import PageHeader from "../components/common/PageHeader";
import FacultyFaceProfileCard from "../components/face/FacultyFaceProfileCard";
import TelegramConnectCard from "../components/student/TelegramConnectCard";
import { useAuth } from "../context/AuthContext";

export default function ProfilePage() {
  const { user, updateProfile, showToast } = useAuth();

  const [profileForm, setProfileForm] = useState({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");

  const [pwdForm, setPwdForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdError, setPwdError] = useState("");

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileError("");
    setSavingProfile(true);
    try {
      await updateProfile(profileForm);
    } catch (err) {
      const data = err.response?.data;
      setProfileError(
        data?.email?.[0] || data?.detail || "Could not update profile."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwdError("");
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      setPwdError("New password and confirmation do not match.");
      return;
    }
    setSavingPwd(true);
    try {
      await apiClient.post("/auth/change-password/", pwdForm);
      setPwdForm({ current_password: "", new_password: "", confirm_password: "" });
      showToast("Password changed successfully.", "success");
    } catch (err) {
      const data = err.response?.data;
      setPwdError(
        data?.current_password?.[0] ||
          data?.new_password?.[0] ||
          data?.confirm_password?.[0] ||
          data?.detail ||
          "Could not update password."
      );
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Account & Security"
        subtitle="Manage your personal contact information and password."
        badge={user?.role}
      />

      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <div className="ct-card p-4 h-100">
            <h2 className="h6 fw-bold mb-3">Profile Details</h2>
            {profileError && (
              <div className="alert alert-danger small py-2">{profileError}</div>
            )}
            <form onSubmit={handleProfileSubmit}>
              <div className="row g-3">
                <div className="col-sm-6">
                  <label className="form-label small fw-semibold">First Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={profileForm.first_name}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, first_name: e.target.value }))
                    }
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-semibold">Last Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={profileForm.last_name}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, last_name: e.target.value }))
                    }
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    value={profileForm.email}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, email: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Phone Number</label>
                  <input
                    type="text"
                    className="form-control"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="Optional"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn ct-btn-primary mt-4"
                disabled={savingProfile}
              >
                {savingProfile ? "Saving..." : "Save Profile"}
              </button>
            </form>
          </div>
        </div>

        <div className="col-12 col-lg-6">
          <div className="ct-card p-4 h-100">
            <h2 className="h6 fw-bold mb-3">Change Password</h2>
            {pwdError && (
              <div className="alert alert-danger small py-2">{pwdError}</div>
            )}
            <form onSubmit={handlePasswordSubmit}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Current Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={pwdForm.current_password}
                  onChange={(e) =>
                    setPwdForm((p) => ({ ...p, current_password: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">New Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={pwdForm.new_password}
                  onChange={(e) =>
                    setPwdForm((p) => ({ ...p, new_password: e.target.value }))
                  }
                  required
                />
                <div className="form-text">Minimum 8 characters, avoid common passwords.</div>
              </div>
              <div className="mb-4">
                <label className="form-label small fw-semibold">Confirm New Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={pwdForm.confirm_password}
                  onChange={(e) =>
                    setPwdForm((p) => ({ ...p, confirm_password: e.target.value }))
                  }
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-dark"
                disabled={savingPwd}
              >
                {savingPwd ? "Updating..." : "Update Password"}
              </button>
            </form>
          </div>
        </div>

        {user?.role === "FACULTY" && (
          <div className="col-12">
            <FacultyFaceProfileCard />
          </div>
        )}

        {user?.role === "STUDENT" && (
          <div className="col-12">
            <TelegramConnectCard />
          </div>
        )}
      </div>
    </div>
  );
}
