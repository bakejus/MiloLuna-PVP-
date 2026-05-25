import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PrivacyPolicyModal from "./PrivacyPolicyModal";

describe("PrivacyPolicyModal", () => {
    test("renders title and intro", () => {
        render(
            <MemoryRouter>
                <PrivacyPolicyModal title="Privatumo politika" intro="Intro text" />
            </MemoryRouter>
        );

        expect(screen.getByRole("heading", { name: "Privatumo politika" })).toBeInTheDocument();
        expect(screen.getByText("Intro text")).toBeInTheDocument();
    });

    test("close button calls onClose when enabled", () => {
        const onClose = jest.fn();

        render(
            <MemoryRouter>
                <PrivacyPolicyModal onClose={onClose} />
            </MemoryRouter>
        );

        fireEvent.click(screen.getByRole("button", { name: "×" }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("accept button toggles disabled state based on checkbox", () => {
        const onAccept = jest.fn();

        render(
            <MemoryRouter>
                <PrivacyPolicyModal onAccept={onAccept} />
            </MemoryRouter>
        );

        const acceptButton = screen.getByRole("button", { name: "Sutinku ir patvirtinu" });
        expect(acceptButton).toBeDisabled();

        const checkbox = screen.getByRole("checkbox");
        fireEvent.click(checkbox);

        expect(acceptButton).toBeEnabled();
        fireEvent.click(acceptButton);
        expect(onAccept).toHaveBeenCalledTimes(1);
    });

    test("accepting state disables button and updates label", () => {
        render(
            <MemoryRouter>
                <PrivacyPolicyModal onAccept={jest.fn()} accepting />
            </MemoryRouter>
        );

        const button = screen.getByRole("button", { name: "Saugoma..." });
        expect(button).toBeDisabled();
    });

    test("renders error message", () => {
        render(
            <MemoryRouter>
                <PrivacyPolicyModal error="Server error" />
            </MemoryRouter>
        );

        expect(screen.getByText("Server error")).toBeInTheDocument();
    });
});
