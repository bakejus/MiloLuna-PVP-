import PrivacyPolicyViewer from "../../components/PrivacyPolicyViewer";

export default function PrivacyPolicy() {
    return (
        <main className="subPageContent">
            <div className="subPageContainer">
                <section className="panel subPagePanel privacyPolicyPage">
                    <div className="privacyPolicyPageHeader">
                        <h1>Privatumo politika</h1>
                        <p>
                            Čia galite peržiūrėti, kaip Milo&Luna tvarko paskyros,
                            augintinių, analizės ir techninius duomenis.
                        </p>
                    </div>

                    <PrivacyPolicyViewer />
                </section>
            </div>
        </main>
    );
}
