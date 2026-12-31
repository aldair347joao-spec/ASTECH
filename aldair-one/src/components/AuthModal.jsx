
import { useState } from "react";
import {
  X,
  ArrowRight,
  LockKeyhole,
  UserRound,
  Mail,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  RefreshCw
} from "lucide-react";

import { authAPI } from "../services/api";
import "./AuthModal.css";

function AuthModal({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");

  const [otpStage, setOtpStage] = useState(false);
  const [otpPurpose, setOtpPurpose] = useState("register");

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isRegister = mode === "register";
  const isForgotPassword = mode === "forgot";
  const isRecoveryOtp = otpStage && otpPurpose === "forgot";
  const isRegistrationOtp = otpStage && otpPurpose === "register";

  function changeMode(nextMode) {
    setMode(nextMode);
    setOtpStage(false);
    setOtpPurpose("register");
    setOtp("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  }

  // Aguarda a conclusão da autenticação e de qualquer processo
  // adicional iniciado pelo componente principal (App.jsx).
  async function finishAuthentication(response) {
    if (response?.success && response?.user && response?.token) {
      try {
        await onAuthenticated?.(response.user);
        onClose?.();
        return true;
      } catch (err) {
        setError(
          err.message ||
          "A autenticação foi concluída, mas ocorreu um erro ao finalizar o processo."
        );
        return false;
      }
    }

    setError(
      response?.message || "Não foi possível concluir a autenticação."
    );

    return false;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Introduz o teu endereço de email.");
      return;
    }

    if (otpStage && !/^\d{6}$/.test(otp)) {
      setError("Introduz o código de verificação de seis dígitos.");
      return;
    }

    if (isRegister && !otpStage && password !== confirmPassword) {
      setError("As palavras-passe não coincidem.");
      return;
    }

    if (isRecoveryOtp && password.length < 8) {
      setError("A nova palavra-passe deve ter pelo menos 8 caracteres.");
      return;
    }

    if (isRecoveryOtp && password !== confirmPassword) {
      setError("As palavras-passe não coincidem.");
      return;
    }

    setLoading(true);

    try {
      // 1. CONFIRMAR REGISTO COM OTP
      if (isRegistrationOtp) {
        const response = await authAPI.verifyRegistration(email, otp);

        await finishAuthentication(response);
        return;
      }

      // 2. CONFIRMAR OTP E ALTERAR PALAVRA-PASSE
      if (isRecoveryOtp) {
        const response = await authAPI.resetPassword(
          email,
          otp,
          password
        );

        setOtpStage(false);
        setOtp("");
        setPassword("");
        setConfirmPassword("");
        setMode("login");

        setSuccess(
          response?.message ||
          "Palavra-passe alterada com sucesso. Já podes iniciar sessão."
        );

        return;
      }

      // 3. PEDIR OTP PARA RECUPERAÇÃO
      if (isForgotPassword) {
        const response = await authAPI.forgotPassword(email);

        setOtpPurpose("forgot");
        setOtpStage(true);
        setOtp("");
        setPassword("");
        setConfirmPassword("");

        setSuccess(
          response?.message ||
          "Se existir uma conta associada a este email, receberás um código de recuperação."
        );

        return;
      }

      // 4. CRIAR CONTA
      if (isRegister) {
        const response = await authAPI.register({
          name: name.trim(),
          email: email.trim(),
          password
        });

        if (response?.requiresOtp === true) {
          setOtpPurpose("register");
          setOtpStage(true);
          setOtp("");

          setSuccess(
            response.message ||
            "Enviámos um código de confirmação para o teu email."
          );

          return;
        }

        if (response?.success && response?.token) {
          await finishAuthentication(response);
          return;
        }

        setError(
          response?.message ||
          "Não foi possível iniciar o registo."
        );

        return;
      }

      // 5. LOGIN DIRETO, SEM OTP
      const response = await authAPI.login({
        email: email.trim(),
        password
      });

      await finishAuthentication(response);

    } catch (err) {
      setError(
        err.message || "Ocorreu um erro inesperado. Tenta novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    if (!isRegistrationOtp) return;

    setError("");
    setSuccess("");
    setResending(true);

    try {
      const response = await authAPI.resendRegistrationCode(email);

      setOtp("");

      setSuccess(
        response?.message ||
        "Enviámos um novo código de confirmação para o teu email."
      );
    } catch (err) {
      setError(
        err.message || "Não foi possível reenviar o código."
      );

      if (err.status === 400 || err.status === 500) {
        setOtpStage(false);
        setOtp("");
        setPassword("");
        setConfirmPassword("");
      }
    } finally {
      setResending(false);
    }
  }

  function backFromOtp() {
    setOtpStage(false);
    setOtp("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  }

  const headingTitle = otpStage
    ? isRecoveryOtp
      ? "Recuperar palavra-passe"
      : "Confirmar o teu email"
    : isForgotPassword
      ? "Recuperar palavra-passe"
      : isRegister
        ? "Criar a tua conta"
        : "Bem-vindo de volta";

  const headingDescription = otpStage
    ? isRecoveryOtp
      ? "Introduz o código recebido no teu email e define uma nova palavra-passe."
      : "Enviámos um código de confirmação para o teu email. Introduz os seis dígitos para ativar a tua conta."
    : isForgotPassword
      ? "Introduz o email associado à tua conta. Enviaremos um código para recuperares o acesso."
      : isRegister
        ? "Junta-te ao ecossistema ALDAIR ONE."
        : "Inicia sessão para aceder à tua área pessoal.";

  const submitLabel = loading
    ? "A processar..."
    : isRegistrationOtp
      ? "Confirmar código"
      : isRecoveryOtp
        ? "Alterar palavra-passe"
        : isForgotPassword
          ? "Enviar código"
          : isRegister
            ? "Enviar código de verificação"
            : "Entrar";

  return (
    <div
      className="auth-overlay"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !loading &&
          !resending
        ) {
          onClose?.();
        }
      }}
    >
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <button
          type="button"
          className="auth-close"
          onClick={onClose}
          disabled={loading || resending}
          aria-label="Fechar"
        >
          <X size={21} />
        </button>

        <div className="auth-brand">
          <img
            src="/aldair-one-favicon.png"
            alt="Logótipo ALDAIR ONE"
            className="auth-brand-mark"
          />

          <span>ALDAIR ONE</span>
        </div>

        <div className="auth-heading">
          <div className="auth-icon">
            {otpStage ? (
              <ShieldCheck size={23} />
            ) : isForgotPassword ? (
              <Mail size={23} />
            ) : isRegister ? (
              <UserRound size={23} />
            ) : (
              <LockKeyhole size={23} />
            )}
          </div>

          <h2 id="auth-title">{headingTitle}</h2>

          <p>{headingDescription}</p>
        </div>

        {!isForgotPassword && !otpStage && (
          <div className="auth-tabs">
            <button
              type="button"
              className={!isRegister ? "active" : ""}
              onClick={() => changeMode("login")}
              disabled={loading}
            >
              Entrar
            </button>

            <button
              type="button"
              className={isRegister ? "active" : ""}
              onClick={() => changeMode("register")}
              disabled={loading}
            >
              Criar conta
            </button>
          </div>
        )}

        {otpStage && (
          <div className="auth-otp-email">
            <Mail size={16} />
            <span>{email}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && !otpStage && (
            <label>
              Nome completo

              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="O teu nome completo"
                minLength={2}
                maxLength={100}
                autoComplete="name"
                required
              />
            </label>
          )}

          {!otpStage && (
            <label>
              Email

              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@email.com"
                autoComplete="email"
                required
              />
            </label>
          )}

          {otpStage && (
            <label className="auth-otp-label">
              Código de verificação

              <input
                className="auth-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(event) =>
                  setOtp(
                    event.target.value.replace(/\D/g, "").slice(0, 6)
                  )
                }
                placeholder="000000"
                maxLength={6}
                pattern="[0-9]{6}"
                aria-label="Código de verificação de seis dígitos"
                required
                autoFocus
              />

              <span className="auth-otp-hint">
                O código é válido durante 10 minutos.
              </span>
            </label>
          )}

          {!isForgotPassword && !otpStage && (
            <label>
              Palavra-passe

              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo de 8 caracteres"
                minLength={8}
                maxLength={128}
                autoComplete={
                  isRegister ? "new-password" : "current-password"
                }
                required
              />
            </label>
          )}

          {isRegister && !otpStage && (
            <label>
              Confirmar palavra-passe

              <input
                type="password"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
                placeholder="Repete a palavra-passe"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                required
              />
            </label>
          )}

          {isRecoveryOtp && (
            <>
              <label>
                Nova palavra-passe

                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>

              <label>
                Confirmar nova palavra-passe

                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  placeholder="Repete a nova palavra-passe"
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>
            </>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="auth-success" role="status">
              <CheckCircle2 size={19} />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            className="auth-submit"
            disabled={loading || resending}
          >
            {submitLabel}

            {!loading && <ArrowRight size={18} />}
          </button>

          {isRegistrationOtp && (
            <button
              type="button"
              className="auth-resend-link"
              onClick={handleResendCode}
              disabled={loading || resending}
            >
              <RefreshCw size={16} />

              {resending ? "A reenviar..." : "Reenviar código"}
            </button>
          )}
        </form>

        {otpStage ? (
          <button
            type="button"
            className="auth-back-link"
            onClick={backFromOtp}
            disabled={loading || resending}
          >
            <ArrowLeft size={16} />
            Voltar
          </button>
        ) : isForgotPassword ? (
          <button
            type="button"
            className="auth-back-link"
            onClick={() => changeMode("login")}
            disabled={loading}
          >
            <ArrowLeft size={16} />
            Voltar ao início de sessão
          </button>
        ) : (
          !isRegister && (
            <button
              type="button"
              className="auth-forgot-link"
              onClick={() => changeMode("forgot")}
              disabled={loading}
            >
              Esqueci-me da palavra-passe
            </button>
          )
        )}

        <p className="auth-terms">
          ALDAIR ONE — One Platform. Multiple Solutions.
        </p>
      </section>
    </div>
  );
}

export default AuthModal;
