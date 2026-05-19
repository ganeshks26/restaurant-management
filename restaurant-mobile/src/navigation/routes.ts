export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  Menu: undefined;
  Orders:
    | {
        tableId?: string;
        tableNumber?: string;
      }
    | undefined;
  Kitchen: undefined;
  Payments: undefined;
  Tables: undefined;
  Staff: undefined;
  Inventory: undefined;
  Settings: undefined;
  Profile: undefined;
  More: undefined;
};

export type MoreStackParamList = {
  MoreHome: undefined;
  Tables: undefined;
  Menu: undefined;
  Staff: undefined;
  Inventory: undefined;
  Settings: undefined;
  Profile: undefined;
};
