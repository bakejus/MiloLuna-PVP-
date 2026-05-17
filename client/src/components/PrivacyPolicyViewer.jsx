import { PRIVACY_POLICY_TEXT, PRIVACY_POLICY_VERSION } from "../content/privacyPolicy";

export default function PrivacyPolicyViewer({ compact = false }) {
    return (
        <article className={`privacyPolicyViewer ${compact ? "compact" : ""}`}>
            <div className="privacyPolicyMeta">Versija: {PRIVACY_POLICY_VERSION}</div>
            <pre className="privacyPolicyText">{PRIVACY_POLICY_TEXT}</pre>
        </article>
    );
}
