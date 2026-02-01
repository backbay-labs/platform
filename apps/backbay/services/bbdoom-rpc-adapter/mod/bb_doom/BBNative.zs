class BBFile native
{
  static native string ReadText(string path);
  static native bool WriteText(string path, string payload);
}
