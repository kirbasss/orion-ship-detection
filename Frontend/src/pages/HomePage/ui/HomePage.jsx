import { useState } from "react";
import { LibraryContent } from "@/shared/ui/widgets/LibraryContent";
import { Header } from "@/shared/ui/widgets/Header";
import classes from "./HomePage.module.scss";

function initialTheme() {
    try {
        const saved = localStorage.getItem("orion.theme");
        if (saved === "dark" || saved === "light") return saved;
    } catch {
        // Storage can be disabled in private browsing.
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const HomePage = () => {
    const [theme, setTheme] = useState(initialTheme);

    function toggleTheme() {
        const next = theme === "light" ? "dark" : "light";
        setTheme(next);
        try {
            localStorage.setItem("orion.theme", next);
        } catch {
            // The selection still applies for this session.
        }
    }

    return (
        <main className={classes.main} data-theme={theme}>
            <Header theme={theme} onToggleTheme={toggleTheme} />
            <LibraryContent />
        </main>
    );
};

export default HomePage;
