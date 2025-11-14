import { ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Menu, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient"; // ✅ make sure this path is correct

interface LayoutProps {
  children: ReactNode;
  isAuthenticated?: boolean;
  showNav?: boolean;
}

export function Layout({
  children,
  isAuthenticated = false,
  showNav = true,
}: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: "Chat", href: "/chat" },
    { label: "Dashboard", href: "/dashboard" },
    { label: "Journal", href: "/journal" },
    { label: "Settings", href: "/settings" },
  ];

  const isActive = (href: string) =>
    location.pathname === href
      ? "text-primary border-b-2 border-primary"
      : "text-muted-foreground hover:text-foreground";

  // ✅ Logout function
  const handleLogout = async () => {
    try {
      await supabase.auth.signOut(); // clear session
      navigate("/");
      window.scrollTo(0, 0);
 // redirect to Welcome page
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2">
            <img
              src="/mindcare-logo.jpeg"
              alt="MindCare Logo"
              className="h-8 w-8 rounded-md object-cover"
            />
            <span className="hidden text-xl font-bold text-foreground sm:inline">
              MindCare
            </span>
          </Link>

          {/* Desktop Navigation */}
          {showNav && isAuthenticated && (
            <nav className="hidden md:flex gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${isActive(item.href)}`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}

          {/* Right side actions */}
          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <>
                {/* Mobile menu button */}
                <button
                  className="md:hidden p-2 hover:bg-muted rounded-lg transition-colors"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                >
                  {mobileMenuOpen ? (
                    <X className="h-5 w-5" />
                  ) : (
                    <Menu className="h-5 w-5" />
                  )}
                </button>

                {/* ✅ Working Logout Button */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className="gap-2"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Logout</span>
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Navigation */}
        {showNav && isAuthenticated && mobileMenuOpen && (
          <div className="border-t border-border md:hidden bg-card">
            <nav className="container mx-auto flex flex-col gap-2 px-4 py-3">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                    location.pathname === item.href
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground hover:bg-muted"
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Main content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-border bg-card text-center py-6 text-sm text-muted-foreground">
        <p>
          MindCare © 2025. Mental health matters.{" "}
          <span className="text-crisis">
            If you're in crisis, call MindCare: +91 8296854989
          </span>
        </p>
      </footer>
    </div>
  );
}
