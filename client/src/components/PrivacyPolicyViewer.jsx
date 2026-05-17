import { PRIVACY_POLICY_TEXT } from "../content/privacyPolicy";

export default function PrivacyPolicyViewer({ compact = false }) {
    return (
        <article className={`privacyPolicyViewer ${compact ? "compact" : ""}`}>
            <pre className="privacyPolicyText">{PRIVACY_POLICY_TEXT}</pre>
        </article>
    );
}
