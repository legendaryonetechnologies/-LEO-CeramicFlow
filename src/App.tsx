import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { CataloguePage } from './pages/CataloguePage';
import { OrdersPage } from './pages/OrdersPage';
import { BatchesPage } from './pages/BatchesPage';
import { InspectionsPage } from './pages/InspectionsPage';
import { StockPage } from './pages/StockPage';
import { DispatchPage } from './pages/DispatchPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="catalogue" element={<CataloguePage />} />
          <Route path="catalogue/:id" element={<CataloguePage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrdersPage />} />
          <Route path="batches" element={<BatchesPage />} />
          <Route path="batches/:id" element={<BatchesPage />} />
          <Route path="inspections" element={<InspectionsPage />} />
          <Route path="inspections/:id" element={<InspectionsPage />} />
          <Route path="stock" element={<StockPage />} />
          <Route path="stock/:id" element={<StockPage />} />
          <Route path="dispatch" element={<DispatchPage />} />
          <Route path="dispatch/:id" element={<DispatchPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
