@Entry
@Component
struct Index {
  @State message: string = 'Hello World';

  private updateLabel(value: string): void {
    this.message = value;
  }

  build() {
    Button(this.message)
      .accessibilityText(this.message)
      .onClick(() => this.updateLabel('Welcome'))
  }
}
