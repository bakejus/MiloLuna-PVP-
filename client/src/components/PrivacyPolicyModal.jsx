import { Link } from "react-router-dom";
import PrivacyPolicyViewer from "./PrivacyPolicyViewer";

export default function PrivacyPolicyModal({
    title = "Privatumo politika",
    intro = "Prieš tęsiant reikia susipažinti su privatumo politika.",
    required = false,
    canClose = true,
    onClose,
    onAccept,
    accepting = false,
    error = "",
}) {
    return (
        <div className="loginModalCard privacyPolicyModalCard" onClick={(e) => e.stopPropagation()}>
            {canClose && (
                <button className="loginModalClose" onClick={onClose} type="button">
                    ×
                </button>
            )}

            <div className="loginModalHeader privacyPolicyModalHeader">
                <h1>{title}</h1>
                <p>{intro}</p>
                {required && (
                    <p className="privacyPolicyRequiredNote">
                        Šis langas užsidarys tik tada, kai patvirtinsite privatumo politiką.
                    </p>
                )}
            </div>

            <div className="privacyPolicyModalBody">
                <PrivacyPolicyViewer compact />
            </div>

            <div className="privacyPolicyModalActions">
                <Link
                    className="privacyPolicyInlineLink"
                    to="/privacy-policy"
                    target="_blank"
                    rel="noreferrer"
                >
                    Atidaryti atskirame puslapyje
                </Link>

                {onAccept && (
                    <button
                        type="button"
                        className="loginPrimaryBtn privacyPolicyAcceptBtn"
                        onClick={onAccept}
                        disabled={accepting}
                    >
                        {accepting ? "Saugoma..." : "Sutinku ir patvirtinu"}
                    </button>
                )}
            </div>

            {error && <p className="loginMessage privacyPolicyError">{error}</p>}
        </div>
    );
}
