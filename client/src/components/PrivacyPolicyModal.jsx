import { Link } from "react-router-dom";
import { useState } from "react";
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
    const [hasConfirmedRead, setHasConfirmedRead] = useState(false);
    const acceptDisabled = accepting || !hasConfirmedRead;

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

            {onAccept && (
                <label className="privacyPolicyReadConfirm">
                    <input
                        type="checkbox"
                        checked={hasConfirmedRead}
                        onChange={(e) => setHasConfirmedRead(e.target.checked)}
                    />
                    <span>{"Perskai\u010diau ir patvirtinu, kad susipa\u017einau su privatumo politika."}</span>
                </label>
            )}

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
                        disabled={acceptDisabled}
                    >
                        {accepting ? "Saugoma..." : "Sutinku ir patvirtinu"}
                    </button>
                )}
            </div>

            {error && <p className="loginMessage privacyPolicyError">{error}</p>}
        </div>
    );
}
