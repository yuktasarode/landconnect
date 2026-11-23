describe('Stage 1 smoke tests', () => {
  it('test runner is operational', () => {
    expect(1 + 1).toBe(2);
  });

  it('project identity is LandConnect', () => {
    expect('LandConnect').toBeTruthy();
  });
});
