import { useState } from "react";

const faqItems = [
    {
        question: "Ką daro ši svetainė?",
        answer:
            "Ši svetainė analizuoja ant augintinių maisto pakuočių esančius teiginius ir padeda vartotojams įvertinti jų patikimumą.",
    },
    {
        question: "Kam skirta ši svetainė?",
        answer:
            "Svetainė skirta šunų ir kačių savininkams, kurie nori geriau suprasti gyvūnų maisto sudėtį ir priimti labiau pagrįstus sprendimus.",
    },
    {
        question: "Kokių augintinių maistą galima analizuoti?",
        answer: "Šiuo metu svetainėje galima analizuoti šunų ir kačių maisto produktus.",
    },
    {
        question: "Ar visi produktai gali būti analizuojami?",
        answer:
            "Gali būti analizuojami visi kačių ir šunų maisto produktai, turintys gamintojo aprašymą ir sudėties informaciją.",
    },
    {
        question: "Ar svetaine galima naudotis neprisijungus?",
        answer:
            "Taip, svetaine galima naudotis ir neprisijungus, tačiau tokiu atveju negalėsite išsaugoti atliktų produkto analizių.",
    },
    {
        question: "Ar svetainė yra nemokama?",
        answer:
            "Svetainė siūlo tiek nemokamą, tiek mokamą planą. Daugiau informacijos apie planus galite rasti plano keitimo puslapyje.",
    },
    {
        question: "Kaip atlikti analizę?",
        answer:
            "Norėdami atlikti analizę, pradiniame puslapyje paspauskite mygtuką „Pradėti“ ir įkelkite informaciją apie produktą, kurį norite analizuoti, į lauką su užrašu „Įrašykite produkto sudėtį arba papildomą informaciją...“. Įvedę visą turimą informaciją, spauskite mygtuką „Analizuoti“.",
    },
    {
        question: "Kokią informaciją turėčiau pateikti, kad gaučiau tiksliausią atsakymą?",
        answer:
            "Geriausia pateikti produkto aprašymą iš gamintojo svetainės arba elektroninės parduotuvės, kurioje perkate produktą, taip pat informaciją nuo pačios pakuotės, įskaitant sudėtį.",
    },
    {
        question: "Ar galima įkelti produkto nuotrauką?",
        answer:
            "Taip, svetainėje galite įkelti produkto nuotrauką, iš kurios automatiškai ištraukiamas ant pakuotės esantis tekstas.",
    },
    {
        question: "Kiek nuotraukų galiu įkelti?",
        answer: "Vienai analizei galima įkelti daugiausia 4 produkto nuotraukas.",
    },
    {
        question: "Ar analizė pateikiama realiu laiku?",
        answer:
            "Taip, analizė atliekama automatiškai vos tik įkėlus produkto informaciją ar nuotrauką. Rezultatai pateikiami per kelias sekundes.",
    },
    {
        question: "Iš kur svetainė gauna informaciją analizei?",
        answer:
            "Sistema remiasi produkto sudėtimi, ES reglamentais, moksliniais šaltiniais, viešai prieinama gamintojų informacija ir dirbtinio intelekto analize.",
    },
    {
        question: "Kaip apskaičiuojamas produkto įvertinimas?",
        answer:
            "Produkto įvertinimas apskaičiuojamas pagal nustatytų klaidinančių teiginių kiekį, jų rizikos lygį, trūkstamą informaciją ir produkto tinkamumą konkrečiam augintiniui.",
    },
    {
        question: "Ar galiu analizuoti produktus iš kitų šalių?",
        answer:
            "Taip, sistema gali analizuoti įvairių šalių augintinių maisto produktus, jei pateikiama pakankamai aiški produkto informacija.",
    },
    {
        question: "Ar svetainė veikia mobiliuosiuose įrenginiuose?",
        answer:
            "Taip, svetaine galima naudotis tiek kompiuteryje, tiek telefone ar planšetėje.",
    },
    {
        question: "Ką reiškia produkto patikimumo balas?",
        answer:
            "Patikimumo balas parodo, kiek produkto informacija atrodo aiški, pagrįsta ir patikima pagal atliktą analizę.",
    },
    {
        question: "Ar galiu palyginti kelis produktus?",
        answer:
            "Taip, vartotojai gali analizuoti ir palyginti skirtingus produktus, kad lengviau išsirinktų tinkamiausią variantą savo augintiniui.",
    },
    {
        question: "Ar sistema atpažįsta alergizuojančius ingredientus?",
        answer:
            "Taip, sistema gali nustatyti galimus alergenus ir įspėti vartotoją, jei produktas gali būti netinkamas jo augintiniui.",
    },
    {
        question: "Ar ateityje planuojamos papildomos funkcijos?",
        answer:
            "Taip, ateityje planuojama pridėti daugiau analizės funkcijų, platesnį produktų duomenų kiekį ir personalizuotas rekomendacijas.",
    },
    {
        question: "Ar įkėlus nuotrauką galiu pridėti daugiau informacijos apie produktą?",
        answer:
            "Taip, galite, ir net rekomenduojame tai daryti, nes ne visa informacija nuo pakuotės gali būti tiksliai nuskaityta vien iš nuotraukos.",
    },
    {
        question: "Ar galiu visiškai pasitikėti pateiktais rezultatais?",
        answer:
            "Nors svetainė siekia pateikti kuo tikslesnę informaciją, rezultatai yra grįsti dirbtiniu intelektu ir viešai prieinama informacija, todėl juos reikėtų vertinti kaip pagalbinę, o ne pagrindinę informaciją. Dirbtinis intelektas gali klysti, todėl visada rekomenduojame pasitarti su veterinaru.",
    },
    {
        question: "Ar ši svetainė pakeičia veterinaro rekomendacijas?",
        answer:
            "Ne, ši sistema nepakeičia veterinaro konsultacijos ir yra skirta tik informaciniams tikslams.",
    },
    {
        question: "Ką daryti, jei produktas nerandamas arba analizė nepavyksta?",
        answer:
            "Tokiu atveju rekomenduojame pabandyti įkelti aiškesnę nuotrauką arba pateikti daugiau informacijos apie produktą ir bandyti dar kartą. Jei analizė vis tiek nepavyksta, susisiekite su mumis el. paštu miloluna.support@gmail.com.",
    },
    {
        question: "Ar mano pateikti duomenys yra saugomi?",
        answer: "Vartotojų duomenys yra tvarkomi laikantis privatumo politikos.",
    },
    {
        question: "Kam naudojami mano pateikti duomenys?",
        answer:
            "Pateikti duomenys naudojami tik analizei atlikti ir sistemos veikimui gerinti.",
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
                            Čia rasite dažniausiai užduodamus klausimus ir atsakymus apie
                            svetainės veikimą, analizės rezultatus ir naudojimą.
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
