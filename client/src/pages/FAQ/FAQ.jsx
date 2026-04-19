import { useState } from "react";

const faqItems = [
    {
        question: "Klausimas 1",
        answer: "Atsakymas 1",
    },
    {
        question: "Klausimas 2",
        answer: "Atsakymas 2",
    },
    {
        question: "Klausimas 3",
        answer: "Atsakymas 3",
    },
];

function FAQItem({ question, answer, isOpen, onToggle }) {
    return (
        <article className={`faqItem ${isOpen ? "open" : ""}`}>
            <button
                type="button"
                className="faqTrigger"
                onClick={onToggle}
                aria-expanded={isOpen}
            >
                <span>
                    <span className="faqLabel">Klausimas</span>
                    <span className="faqQuestion">{question}</span>
                </span>
                <span className="faqIcon" aria-hidden="true">
                    <span className="faqChevron" />
                </span>
            </button>

            {isOpen ? <p className="faqAnswer">{answer}</p> : null}
        </article>
    );
}

export default function FAQ() {
    const [openIndex, setOpenIndex] = useState(null);

    return (
        <main className="subPageContent">
            <div className="subPageContainer">
                <section className="panel subPagePanel faqSection">
                    <div className="faqIntro">
                        <h1>DUK</h1>
                        <p>
                            Čia bus pateikti dažniausiai užduodami klausimai ir atsakymai apie
                            svetainės veikimą, rezultatų interpretavimą ir naudojimą.
                        </p>
                    </div>

                    <div className="faqList">
                        {faqItems.map((item, index) => (
                            <FAQItem
                                key={item.question}
                                question={item.question}
                                answer={item.answer}
                                isOpen={openIndex === index}
                                onToggle={() =>
                                    setOpenIndex((current) =>
                                        current === index ? null : index
                                    )
                                }
                            />
                        ))}
                    </div>
                </section>
            </div>
        </main>
    );
}
