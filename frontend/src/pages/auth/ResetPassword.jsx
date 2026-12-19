import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { getApiBaseUrl } from "../../Services/authUtils";
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from "../../utils/passwordPolicy";

function ResetPassword() {
  const navigate = useNavigate();
  const { token } = useParams();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const specialCharCount = (password.match(/[^A-Za-z0-9\s]/g) || []).length;
  const passwordRules = [
    {
      label: "At least 8 characters",
      met: password.length >= 8,
    },
    {
      label: "Includes uppercase and lowercase letters",
      met: /[A-Z]/.test(password) && /[a-z]/.test(password),
    },
    {
      label: "Includes at least one number",
      met: /\d/.test(password),
    },
    {
      label: "Includes 1–3 special characters",
      met: specialCharCount >= 1 && specialCharCount <= 3,
    },
    {
      label: "No spaces",
      met: password.length > 0 && !/\s/.test(password),
    },
  ];
  const allRulesMet = passwordRules.every((rule) => rule.met);
  const isSubmitDisabled = loading || !allRulesMet;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!allRulesMet || !isStrongPassword(password)) {
      return toast.error(PASSWORD_POLICY_MESSAGE);
    }
    if (!token) {
      return toast.error("Invalid reset token");
    }

    try {
      setLoading(true);
      const response = await axios.put(`${getApiBaseUrl()}/api/auth/reset-password/${token}`, {
        password,
      });

      toast.success(response?.data?.message || "Password reset successful");
      navigate("/login");
    } catch (error) {
      console.error("Reset Password Error:", error);
      toast.error(error?.response?.data?.message || "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-right">
        <h1 className="auth-title">Reset Password</h1>

        <form onSubmit={handleSubmit}>
          <input
            type="password"
            placeholder="New Password"
            className="auth-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="reset-password-rules"
            required
          />

          <ul
            id="reset-password-rules"
            aria-live="polite"
            style={{
              listStyle: "none",
              padding: 0,
              margin: "0 0 14px 2px",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              fontSize: "13px",
              lineHeight: 1.4,
            }}
          >
            {passwordRules.map((rule) => {
              const color = rule.met ? "#16a34a" : "#dc2626";
              return (
                <li
                  key={rule.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    color,
                    transition: "color 0.2s ease",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: "7px",
                      height: "7px",
                      borderRadius: "9999px",
                      backgroundColor: color,
                      flexShrink: 0,
                      transition: "background-color 0.2s ease",
                    }}
                  />
                  <span>{rule.label}</span>
                </li>
              );
            })}
          </ul>

          <button
            type="submit"
            className="auth-btn"
            disabled={isSubmitDisabled}
            style={{
              backgroundColor: !allRulesMet ? "#9ca3af" : undefined,
              cursor: isSubmitDisabled ? "not-allowed" : "pointer",
              transition: "background-color 0.3s ease, opacity 0.3s ease",
            }}
          >
            {loading ? "Resetting..." : "Reset Password"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default ResetPassword;
