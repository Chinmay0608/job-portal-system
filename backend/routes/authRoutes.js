const express = require("express");

const { body } = require("express-validator");
const validateRequest = require("../middleware/validationMiddleware");
const upload = require("../middleware/multer");
const { protect } = require("../middleware/authMiddleware");
const {
  registerUser,
  loginUser,
  uploadResume,
  googleLogin,
  forgotPassword,
  resetPassword,
  logoutUser,
} = require("../controllers/authController");

const { authLimiter } = require("../middleware/rateLimiter");
const { requestOtp, confirmOtp } = require("../controllers/accountDeletionController");
const { PASSWORD_POLICY_MESSAGE, isStrongPassword } = require("../utils/passwordPolicy");

const router = express.Router();

/* ==========================
   AUTH ROUTES
========================== */
router.post(
  "/register",
  authLimiter,
  [
    body("name")
      .trim()
      .isLength({ min: 2 })
      .withMessage("Name must be at least 2 characters"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("password")
      .custom((password) => isStrongPassword(password))
      .withMessage(PASSWORD_POLICY_MESSAGE),
    body("role")
      .isIn(["candidate", "recruiter"])
      .withMessage("Role must be either candidate or recruiter"),
  ],
  validateRequest,
  registerUser,
);
router.post("/login", authLimiter, loginUser);
router.post("/google-login", authLimiter, googleLogin);
router.post("/logout", logoutUser);
router.post("/account-deletion/otp", protect, authLimiter, requestOtp);
router.post("/account-deletion/confirm", protect, authLimiter, confirmOtp);

/* ==========================
   PASSWORD RESET
========================== */
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password/:token", authLimiter, resetPassword);
router.put("/reset-password/:token", authLimiter, resetPassword);

/* ==========================
   RESUME UPLOAD
========================== */
router.post("/upload-resume", protect, upload.single("resume"), uploadResume);

module.exports = router;
