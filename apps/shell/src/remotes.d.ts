// Type stubs for the federated remotes. Each remote's exposed modules are default-exported React components.
declare module 'cart/App' {
  const Component: import('react').ComponentType;
  export default Component;
}

declare module 'cart/CartDrawer' {
  const Component: import('react').ComponentType<{ open: boolean; onClose: () => void }>;
  export default Component;
}

declare module 'catalog/App' {
  const Component: import('react').ComponentType;
  export default Component;
}

declare module 'checkout/App' {
  const Component: import('react').ComponentType;
  export default Component;
}

declare module 'admin/App' {
  const Component: import('react').ComponentType;
  export default Component;
}
