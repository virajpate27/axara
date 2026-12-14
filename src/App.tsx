import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { SiteSettingsProvider } from "@/hooks/useSiteSettings";
import SiteGate from "@/components/SiteGate";
import { Chatbot } from "@/components/chatbot/Chatbot";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Courses from "./pages/Courses";
import Inquiry from "./pages/Inquiry";
import ExamRegistration from "./pages/ExamRegistration";
import Dashboard from "./pages/Dashboard";
import AdminPanel from "./pages/AdminPanel";
import Gallery from "./pages/Gallery";
import Profile from "./pages/Profile";
import DeveloperPanel from "./pages/DeveloperPanel";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <SiteSettingsProvider>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <SiteGate>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/inquiry" element={<Inquiry />} />
            <Route path="/exam-registration" element={<ExamRegistration />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/admin" element={<AdminPanel />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/developer" element={<DeveloperPanel />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </SiteGate>
          <Chatbot />
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
    </SiteSettingsProvider>
  </QueryClientProvider>
);

export default App;
